#!/usr/bin/env node
/**
 * ui-sdk 页面 MCP server（stdio）——薄壳。
 *
 * 实现在 `@ui-sdk-agent/driver/mcp`（packages/agent-driver）：六个工具、
 * JSON-RPC 处理、审计接缝都在那边；这里只负责启动。
 *
 *   node mcp/ui-sdk-page.mjs
 *
 * 环境变量：
 *   UI_SDK_BRIDGE_URL     桥的调用地址，默认 http://127.0.0.1:5174/agent
 *   UI_SDK_BRIDGE_TOKEN   桥要求 token 时填同一个值
 *   UI_SDK_BRIDGE_TARGET  多个页面时按 id / URL 片段 / 标题挑一个
 *
 * stdout 只写 JSON-RPC，诊断一律走 stderr。
 */
let runStdioServer
try {
  ;({ runStdioServer } = await import("../packages/agent-driver/dist/node/mcp.mjs"))
} catch {
  process.stderr.write(
    "ui-sdk-page：还没有构建驱动包，先跑 `pnpm build:driver`（或 `pnpm -C packages/agent-driver build`）。\n",
  )
  process.exit(1)
}

runStdioServer()
