import { spawn } from "node:child_process"
import { createInterface } from "node:readline"

/**
 * ui-sdk-page MCP server 的冒烟测试：真的起子进程、真的走 stdio JSON-RPC、
 * 真的通过本机桥操作一个浏览器页面。跑之前需要两个前提：
 *
 *   1. 页面开着：                 pnpm dev
 *   2. 本机桥在跑：               pnpm bridge
 *
 * 然后：node mcp/smoke-test.mjs
 *
 * 桥地址不同（或多页面要挑一个）就设 UI_SDK_BRIDGE_URL / UI_SDK_BRIDGE_TARGET。
 * 这一版不再走 CDP：桥是唯一后端，调试端口可以关掉。
 */

const child = spawn(process.execPath, ["mcp/ui-sdk-page.mjs"], {
  env: { ...process.env },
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
check(
  "说明里第一条就是 page_task",
  (init.result?.instructions ?? "").split("\n")[1]?.includes("page_task"),
)
console.log("      serverInfo:", JSON.stringify(init.result?.serverInfo))

// 2. 通知（不该有回应）
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n")

// 3. 工具清单
const list = await call("tools/list", {})
const names = (list.result?.tools ?? []).map((tool) => tool.name)
check("列出 6 个工具", names.length === 6, names.join(", "))
check("工具都带 inputSchema", (list.result?.tools ?? []).every((tool) => tool.inputSchema?.type === "object"))

// 4. 读页面
const snap = await call("tools/call", { name: "page_snapshot", arguments: {} })
const components = JSON.parse(snap.result?.content?.[0]?.text ?? "[]")
check("page_snapshot 拿到组件", components.length >= 3, components.map((c) => c.component).join(", "))

// 5. 任务作用域：跨多次调用点亮同一盏灯
const begun = await call("tools/call", { name: "page_task", arguments: { op: "begin", label: "冒烟测试" } })
const task = JSON.parse(begun.result?.content?.[0]?.text ?? "{}")
check("page_task begin 打开任务", task.open === true && task.label === "冒烟测试", JSON.stringify(task))

// 6. act：改筛选
const act = await call("tools/call", {
  name: "page_act",
  arguments: { steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] },
})
const acted = JSON.parse(act.result?.content?.[0]?.text ?? "{}")
check("page_act 改成功", acted.ok === true, JSON.stringify(acted.values))
check("act 带策略裁决", Array.isArray(acted.decisions) && acted.decisions.length >= 1)

// 7. query：读回筛选结果
const query = await call("tools/call", {
  name: "page_query",
  arguments: { within: "用户列表" },
})
const rows = JSON.parse(query.result?.content?.[0]?.text ?? "[]")
check("page_query 读到行", (rows[0]?.items ?? []).length === 2, (rows[0]?.items ?? []).map((i) => i.label).join(" | "))

// 8. wait：等页面安静下来（不 sleep、不轮询）
const waited = await call("tools/call", {
  name: "page_wait",
  arguments: { kind: "quiet", ms: 100, timeoutMs: 3000 },
})
check("page_wait 命中", waited.result?.isError !== true, (waited.result?.content?.[0]?.text ?? "").slice(0, 60))

// 9. observe：拿到变更
const observe = await call("tools/call", { name: "page_observe", arguments: {} })
const log = JSON.parse(observe.result?.content?.[0]?.text ?? "[]")
check("page_observe 收到变更", log.length >= 1, log.map((c) => `${c.label}/${c.key}/${c.source}`).join(", "))

// 10. 结束任务
const ended = await call("tools/call", { name: "page_task", arguments: { op: "end" } })
const closed = JSON.parse(ended.result?.content?.[0]?.text ?? "{}")
check("page_task end 收掉任务", closed.open === false, JSON.stringify(closed))

// 11. 错误处理：未知工具
const unknown = await call("tools/call", { name: "nope", arguments: {} })
check("未知工具报协议错误", unknown.error?.code === -32602, unknown.error?.message ?? "")

// 12. 工具内部失败以 isError 返回（不炸协议）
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

// 13. ping
const pong = await call("ping", {})
check("ping 有回应", !!pong.result)

console.log(`\n结果：${ok.length} 通过 / ${bad.length} 失败`)
child.kill()
process.exit(bad.length ? 1 : 0)
