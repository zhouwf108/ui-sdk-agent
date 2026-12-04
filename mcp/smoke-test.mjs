import { spawn } from "node:child_process"
import { createInterface } from "node:readline"

/**
 * ui-sdk-page MCP server 的冒烟测试：真的起子进程、真的走 stdio JSON-RPC、
 * 真的操作一个浏览器页面。跑之前需要两个前提：
 *
 *   1. 开发服务在跑：            npm run dev
 *   2. 调试浏览器在 9229 端口：  见下面的启动命令
 *
 * 启动浏览器（PowerShell）：
 *   & "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
 *     --headless=new --remote-debugging-port=9229 `
 *     --user-data-dir="$env:TEMP\edge-mcp" --no-first-run --disable-gpu `
 *     http://localhost:5173/
 *
 * 然后：node mcp/smoke-test.mjs
 * 端口不同就改下面的 UI_SDK_CDP_PORT。
 */

const child = spawn(process.execPath, ["mcp/ui-sdk-page.mjs"], {
  // 不显式指定时强制 CDP：让这条测试不因为本机桥开着而走错后端
  env: { ...process.env, UI_SDK_CDP_PORT: "9229", UI_SDK_BRIDGE_URL: process.env.UI_SDK_BRIDGE_URL ?? "off" },
  stdio: ["pipe", "pipe", "inherit"],
})

let id = 0
const pending = new Map()
createInterface({ input: child.stdout }).on("line", (line) => {
  const text = line.trim()
  if (!text) return
  const message = JSON.parse(text)
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
  }
})
const call = (method, params) =>
  new Promise((resolve) => {
    const next = ++id
    pending.set(next, resolve)
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: next, method, params }) + "\n")
  })

const ok = []
const bad = []
const check = (name, condition, detail = "") => {
  ;(condition ? ok : bad).push(name)
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`)
}

// 1. 握手
const init = await call("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "probe", version: "1" },
})
check("initialize 返回协议版本", init.result?.protocolVersion === "2025-06-18", init.result?.protocolVersion)
check("声明了 tools 能力", !!init.result?.capabilities?.tools)
console.log("      serverInfo:", JSON.stringify(init.result?.serverInfo))

// 2. 通知（不该有回应）
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n")

// 3. 工具清单
const list = await call("tools/list", {})
const names = (list.result?.tools ?? []).map((tool) => tool.name)
check("列出 5 个工具", names.length === 5, names.join(", "))
check("工具都带 inputSchema", (list.result?.tools ?? []).every((tool) => tool.inputSchema?.type === "object"))

// 4. 读页面
const snap = await call("tools/call", { name: "page_snapshot", arguments: {} })
const components = JSON.parse(snap.result?.content?.[0]?.text ?? "[]")
check("page_snapshot 拿到组件", components.length >= 3, components.map((c) => c.component).join(", "))

// 5. act：改筛选
const act = await call("tools/call", {
  name: "page_act",
  arguments: { steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] },
})
const acted = JSON.parse(act.result?.content?.[0]?.text ?? "{}")
check("page_act 改成功", acted.ok === true, JSON.stringify(acted.values))

// 6. query：读回筛选结果
const query = await call("tools/call", {
  name: "page_query",
  arguments: { within: "用户列表" },
})
const rows = JSON.parse(query.result?.content?.[0]?.text ?? "[]")
check("page_query 读到行", (rows[0]?.items ?? []).length === 2, (rows[0]?.items ?? []).map((i) => i.label).join(" | "))

// 7. observe：拿到变更
const observe = await call("tools/call", { name: "page_observe", arguments: {} })
const log = JSON.parse(observe.result?.content?.[0]?.text ?? "[]")
check("page_observe 收到变更", log.length >= 1, log.map((c) => `${c.label}/${c.key}/${c.source}`).join(", "))

// 8. eval 逃生口（桥后端没有这条路，应当明确报错）
const evaluated = await call("tools/call", {
  name: "page_eval",
  arguments: { expression: "document.querySelectorAll('[role=\"gridcell\"]').length" },
})
if (process.env.UI_SDK_BRIDGE_URL) {
  check(
    "桥后端明确拒绝 page_eval",
    evaluated.result?.isError === true,
    (evaluated.result?.content?.[0]?.text ?? "").slice(0, 50),
  )
} else {
  check(
    "page_eval 能读 DOM",
    Number(evaluated.result?.content?.[0]?.text) >= 8,
    evaluated.result?.content?.[0]?.text,
  )
}

// 9. 错误处理：未知工具
const unknown = await call("tools/call", { name: "nope", arguments: {} })
check("未知工具报错", !!unknown.error || unknown.result?.isError === true, unknown.error?.message ?? "")

// 10. 工具内部失败以 isError 返回（不炸协议）
const failing = await call("tools/call", {
  name: "page_act",
  arguments: { steps: [{ ref: "不存在的东西", action: "press" }] },
})
const failed = JSON.parse(failing.result?.content?.[0]?.text ?? "{}")
check(
  "act 被拒绝时返回 ok:false（工具本身成功）",
  failing.result?.isError !== true && failed.ok === false,
  (failed.error?.message ?? "").slice(0, 60),
)

// 11. ping
const pong = await call("ping", {})
check("ping 有回应", !!pong.result)

console.log(`\n结果：${ok.length} 通过 / ${bad.length} 失败`)
child.kill()
process.exit(bad.length ? 1 : 0)
