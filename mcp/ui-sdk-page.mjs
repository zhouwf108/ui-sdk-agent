#!/usr/bin/env node
/**
 * ui-sdk 页面 MCP server（stdio）——项目侧的启动适配。
 *
 * 实现属于 `@ui-sdk-agent/driver/mcp`（六个工具、JSON-RPC、审计接缝都在那边）。
 * 这里只负责**部署策略**：读环境变量、给本项目的默认桥地址、把参数传进去。
 * 包本身不读环境变量、也不写默认 IP / 端口。
 *
 *   node mcp/ui-sdk-page.mjs
 *
 * 环境变量：
 *   UI_SDK_BRIDGE_URL     桥的调用地址，本项目的默认 http://127.0.0.1:5174/agent
 *   UI_SDK_BRIDGE_TOKEN   桥要求 token 时填同一个值
 *   UI_SDK_BRIDGE_TARGET  多个页面时按 id / URL 片段 / 标题挑一个
 *
 * stdout 只写 JSON-RPC，诊断一律走 stderr。
 */
const bridgeUrl = process.env.UI_SDK_BRIDGE_URL ?? "http://127.0.0.1:5174/agent"
const token = process.env.UI_SDK_BRIDGE_TOKEN ?? ""
const target = process.env.UI_SDK_BRIDGE_TARGET ?? ""

let runStdioServer
try {
  ;({ runStdioServer } = await import("@ui-sdk-agent/driver/mcp"))
} catch {
  process.stderr.write(
    "ui-sdk-page：还没有构建驱动包，先跑 `pnpm build:driver`（或 `pnpm -C packages/agent-driver build`）。\n",
  )
  process.exit(1)
}

runStdioServer({
  bridgeUrl,
  ...(token ? { token } : {}),
  ...(target ? { target } : {}),
})
