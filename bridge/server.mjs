#!/usr/bin/env node
/**
 * ui-sdk 页面桥服务（本地控制通道）——项目侧的启动适配。
 *
 * 实现属于 `@ui-sdk-agent/driver/bridge/server`；这里只负责**部署策略**：
 * 读环境变量、给出本项目的默认地址/端口/允许来源、把信号转成优雅关闭、
 * 打印一条启动日志。包本身不猜环境，这些值全部由这里传进去。
 *
 *   node bridge/server.mjs
 *
 * 环境变量：
 *   AGENT_BRIDGE_HOST     本项目的默认 127.0.0.1（只绑回环；绑别的地址必须自己接 authenticate）
 *   AGENT_BRIDGE_PORT     本项目的默认 5174
 *   AGENT_BRIDGE_PATH     WebSocket 路径，默认 /__agent
 *   AGENT_BRIDGE_TOKEN    设置了就要求 token（WS 用 ?token=，HTTP 用 Bearer）
 *   AGENT_BRIDGE_ORIGINS  允许的页面来源，逗号分隔；默认本机 5173 / 4173
 *   AGENT_BRIDGE_TIMEOUT  单次调用超时，毫秒，默认 320000（比确认框的 5 分钟再长一点）
 */
const host = process.env.AGENT_BRIDGE_HOST ?? "127.0.0.1"
const port = Number(process.env.AGENT_BRIDGE_PORT ?? 5174)
const path = process.env.AGENT_BRIDGE_PATH ?? "/__agent"
const token = process.env.AGENT_BRIDGE_TOKEN ?? ""
const timeoutMs = Number(process.env.AGENT_BRIDGE_TIMEOUT ?? 320_000)
const origins = (
  process.env.AGENT_BRIDGE_ORIGINS ??
  "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)

const log = (message) => process.stderr.write(`[bridge] ${message}\n`)

let createBridgeServer
try {
  ;({ createBridgeServer } = await import("@ui-sdk-agent/driver/bridge/server"))
} catch {
  log("还没有构建驱动包：先跑 `pnpm build:driver`（或 `pnpm -C packages/agent-driver build`）。")
  process.exit(1)
}

const server = createBridgeServer({
  host,
  port,
  path,
  origins,
  ...(token ? { token } : {}),
  timeoutMs,
  onPage: ({ type, page }) => {
    log(
      type === "open"
        ? `页面连上：${page.url || "(还没报地址)"}`
        : `页面断开：${page.id}`,
    )
  },
})

const listening = await server.listen()
log(
  `HTTP http://${listening.host}:${listening.port}/agent · WS ws://${listening.host}:${listening.port}${path}` +
    `${token ? " · 需要 token" : ""}`,
)

let closing = false
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    if (closing) {
      return
    }
    closing = true
    log("正在关闭…")
    await server.close()
    process.exit(0)
  })
}
