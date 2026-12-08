#!/usr/bin/env node
/**
 * ui-sdk 页面 MCP server（Streamable HTTP）——项目侧的启动适配。
 *
 * 实现属于 `@ui-sdk-agent/driver/mcp/http`（协议、会话、SSE、CORS 都在那边）。
 * 这里只负责**部署策略**：读环境变量、给本项目的默认地址、把 Bearer 换成
 * authenticate、把信号转成优雅关闭。包本身不读环境变量、也不写默认 IP / 端口。
 *
 *   node mcp/ui-sdk-page-http.mjs
 *
 * 环境变量：
 *   UI_SDK_BRIDGE_URL     桥的调用地址，本项目默认 http://127.0.0.1:5174/agent
 *   UI_SDK_BRIDGE_TOKEN   桥要求 token 时填同一个值（这是桥的 token，不是 MCP 的）
 *   UI_SDK_BRIDGE_TARGET  多个页面时按 id / URL 片段 / 标题挑一个
 *   UI_SDK_MCP_HOST       默认 127.0.0.1；绑其他地址必须设 UI_SDK_MCP_TOKEN
 *   UI_SDK_MCP_PORT       本项目默认 5175
 *   UI_SDK_MCP_PATH       默认 /mcp
 *   UI_SDK_MCP_TOKEN      设置了就要求 Authorization: Bearer <token>
 *   UI_SDK_MCP_ORIGINS    允许的浏览器来源，逗号分隔；默认本机 5173 / 4173，
 *                         设为 * 表示不校验（只适合回环）
 *
 * 一个进程只连一个页面；要同时驱动多个页面，起第二个实例并各给一个 target。
 */
const bridgeUrl = process.env.UI_SDK_BRIDGE_URL ?? "http://127.0.0.1:5174/agent"
const bridgeToken = process.env.UI_SDK_BRIDGE_TOKEN ?? ""
const target = process.env.UI_SDK_BRIDGE_TARGET ?? ""
const host = process.env.UI_SDK_MCP_HOST ?? "127.0.0.1"
const port = Number(process.env.UI_SDK_MCP_PORT ?? 5175)
const path = process.env.UI_SDK_MCP_PATH ?? "/mcp"
const token = process.env.UI_SDK_MCP_TOKEN ?? ""

const originEnv =
  process.env.UI_SDK_MCP_ORIGINS ??
  "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
const origins =
  originEnv.trim() === "*"
    ? []
    : originEnv
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)

const log = (message) => process.stderr.write(`[mcp:http] ${message}\n`)

let runHttpMcpServer
try {
  ;({ runHttpMcpServer } = await import("@ui-sdk-agent/driver/mcp/http"))
} catch {
  log("还没有构建驱动包：先跑 `pnpm build:driver`（或 `pnpm -C packages/agent-driver build`）。")
  process.exit(1)
}

let server
try {
  server = runHttpMcpServer({
    host,
    port,
    path,
    origins,
    bridgeUrl,
    ...(bridgeToken ? { token: bridgeToken } : {}),
    ...(target ? { target } : {}),
    // 非回环地址没有 token 时构造会抛错，这里就是那道 fail-closed 的边界。
    ...(token
      ? {
          authenticate: (request) =>
            request.token === token ? { id: "ui-sdk-mcp", name: "mcp client" } : null,
        }
      : {}),
  })
} catch (error) {
  log(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

const address = await server.listen()
log(
  `POST http://${address.host}:${address.port}${address.path}` +
    `${token ? " · 需要 Bearer token" : ""}` +
    `${target ? ` · 目标 ${target}` : ""}`,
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
