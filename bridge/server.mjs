#!/usr/bin/env node
/**
 * ui-sdk 页面桥服务 —— 项目侧的启动适配。
 *
 * 一个进程、一个端口，同时服务三件事：
 *
 *   ws://host:port/__agent   页面自己连进来
 *   http://host:port/agent   调用页面（`GET /agent/status`、`POST /agent`）
 *   http://host:port/mcp     MCP over HTTP（Streamable HTTP），给芝麻这类客户端
 *
 * 实现属于 `@ui-sdk-agent/driver/bridge/server` 与 `@ui-sdk-agent/driver/mcp/http`；
 * 这里只负责**部署策略**：读环境变量、给本项目的默认地址/端口/允许来源、
 * 把信号转成优雅关闭、打印一条启动日志。包本身不猜环境，这些值全部由这里传进去。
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
 *
 *   UI_SDK_MCP_OFF=1      不挂 /mcp（只当桥用）
 *   UI_SDK_MCP_PATH       MCP 路径，默认 /mcp
 *   UI_SDK_MCP_TOKEN      设置了就要求 Authorization: Bearer <token>（不是桥的 token）
 *   UI_SDK_MCP_ORIGINS    MCP 允许的浏览器来源，默认与 AGENT_BRIDGE_ORIGINS 相同；* 表示不校验
 *   UI_SDK_BRIDGE_TARGET  MCP 操作哪个页面；缺省用最后连上的那个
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

const mcpOff = process.env.UI_SDK_MCP_OFF === "1"
const mcpPath = process.env.UI_SDK_MCP_PATH ?? "/mcp"
const mcpToken = process.env.UI_SDK_MCP_TOKEN ?? ""
const mcpTarget = process.env.UI_SDK_BRIDGE_TARGET ?? ""
const mcpOriginEnv = process.env.UI_SDK_MCP_ORIGINS ?? origins.join(",")
const mcpOrigins =
  mcpOriginEnv.trim() === "*"
    ? []
    : mcpOriginEnv
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "0:0:0:0:0:0:0:1"])

const log = (message) => process.stderr.write(`[bridge] ${message}\n`)

if (!mcpOff && !LOOPBACK.has(host) && !mcpToken) {
  log(`绑 ${host} 时 /mcp 必须设 UI_SDK_MCP_TOKEN，否则拒绝启动。`)
  process.exit(1)
}

let createBridgeServer
let createMcpHttpHandler
try {
  ;({ createBridgeServer } = await import("@ui-sdk-agent/driver/bridge/server"))
  if (!mcpOff) {
    ;({ createMcpHttpHandler } = await import("@ui-sdk-agent/driver/mcp/http"))
  }
} catch {
  log("还没有构建驱动包：先跑 `pnpm build:driver`（或 `pnpm -C packages/agent-driver build`）。")
  process.exit(1)
}

let bridge
/** `/mcp` 用桥自己进程里的页面，不再走一跳 HTTP；页面在请求时才挑，所以先建 handler 后建桥。 */
const mcp = mcpOff
  ? null
  : createMcpHttpHandler({
      path: mcpPath,
      origins: mcpOrigins,
      resolvePage: () => bridge?.page(mcpTarget || undefined) ?? null,
      ...(mcpToken
        ? {
            authenticate: (request) =>
              request.token === mcpToken ? { id: "ui-sdk-mcp", name: "mcp client" } : null,
          }
        : {}),
    })

bridge = createBridgeServer({
  host,
  port,
  path,
  origins,
  ...(token ? { token } : {}),
  timeoutMs,
  ...(mcp ? { routes: [{ path: mcpPath, handle: mcp.handle }] } : {}),
  onPage: ({ type, page }) => {
    log(
      type === "open"
        ? `页面连上：${page.url || "(还没报地址)"}`
        : `页面断开：${page.id}`,
    )
  },
})

const listening = await bridge.listen()
log(
  `HTTP http://${listening.host}:${listening.port}/agent · WS ws://${listening.host}:${listening.port}${path}` +
    `${mcp ? ` · MCP http://${listening.host}:${listening.port}${mcpPath}` : ""}` +
    `${token ? " · 桥需要 token" : ""}` +
    `${mcpToken ? " · MCP 需要 Bearer" : ""}`,
)

let closing = false
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    if (closing) {
      return
    }
    closing = true
    log("正在关闭…")
    await mcp?.close()
    await bridge.close()
    process.exit(0)
  })
}
