#!/usr/bin/env node
/**
 * stdio 版 MCP：给不支持 HTTP 的客户端用，配合不带 `--mcp` 的 `scripts/server.mjs`。
 *
 *   pnpm serve            # 桥：5174
 *   node scripts/mcp-stdio.mjs
 *
 * 这里同样是**调用方**的代码：JSON-RPC 的读循环、桥调用、超时都归它；
 * 包只提供 `createMcpServer()` 的协议与工具语义。
 *
 * 环境变量：
 *   UI_SDK_BRIDGE_URL     桥的调用地址，默认 http://127.0.0.1:5174/agent
 *   UI_SDK_BRIDGE_TOKEN   桥要求 token 时填同一个值
 *   UI_SDK_BRIDGE_TARGET  多个页面时按 id / URL 片段 / 标题挑一个
 *   AGENT_BRIDGE_TIMEOUT  单次调用超时，毫秒，默认 320000
 *
 * stdout 只写 JSON-RPC，诊断一律走 stderr。
 */
import { createInterface } from "node:readline"
import { createMcpServer } from "@ui-sdk-agent/driver/mcp"

const bridgeUrl = process.env.UI_SDK_BRIDGE_URL ?? "http://127.0.0.1:5174/agent"
const token = process.env.UI_SDK_BRIDGE_TOKEN ?? ""
const target = process.env.UI_SDK_BRIDGE_TARGET ?? ""
const timeoutMs = Number(process.env.AGENT_BRIDGE_TIMEOUT ?? 320_000)

const CODES = new Set([
  "timeout",
  "needs-person",
  "refused",
  "denied",
  "no-page",
  "invalid",
  "disposed",
])

const EMPTY = { phase: "idle", task: null, depth: 0, run: null, waiting: null, revision: 0 }

/** 把桥包成 `PageGateway`：一次调用就是一条 `POST /agent`。 */
function connectBridgePage() {
  let last = EMPTY

  async function post(method, args) {
    let response
    try {
      response = await fetch(bridgeUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ method, args, ...(target ? { target } : {}) }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const code = error?.cause?.code
      throw Object.assign(
        new Error(
          code
            ? `连不上桥 ${bridgeUrl}：${code}。先启动 scripts/server.mjs。`
            : `调用桥失败：${error.message}`,
        ),
        { code: "no-page" },
      )
    }

    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      const code = response.status === 401 || response.status === 403 ? "denied" : "invalid"
      throw Object.assign(new Error(payload?.error ?? `桥返回 HTTP ${response.status}。`), { code })
    }
    if (!payload) {
      throw Object.assign(new Error("桥返回的不是 JSON。"), { code: "invalid" })
    }
    if (!payload.ok) {
      const code = CODES.has(payload.error?.code) ? payload.error.code : "invalid"
      throw Object.assign(new Error(payload.error?.message ?? "页面返回失败"), { code })
    }
    return payload.result
  }

  const refresh = () => {
    void post("state", {})
      .then((state) => {
        last = state
      })
      .catch(() => {})
  }

  return {
    snapshot: () => post("snapshot", {}),
    query: (input) => post("query", input),
    async act(input, options) {
      // signal 不可序列化，取消交给调用方的超时。
      const { signal, ...rest } = options ?? {}
      void signal
      const outcome = await post("act", { ...input, options: rest })
      refresh()
      return outcome
    },
    observe: (options) => post("observe", { clear: options?.clear === true }),
    wait: (condition, options) =>
      post("wait", { condition, options: { ...options, signal: undefined } }),
    async task(op, label) {
      const status = await post("task", { op, ...(label ? { label } : {}) })
      refresh()
      return status
    },
    state: () => last,
  }
}

const page = connectBridgePage()
const server = createMcpServer({ resolvePage: () => page })
const auth = { transport: "stdio", ...(token ? { token } : {}) }

const rl = createInterface({ input: process.stdin })
const pending = new Set()

const write = (message) => {
  if (message === null) {
    return
  }
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

rl.on("line", (line) => {
  const text = line.trim()
  if (!text) {
    return
  }
  let message
  try {
    message = JSON.parse(text)
  } catch {
    return
  }
  const job = (async () => {
    try {
      write(await server.handle(message, auth))
    } catch (error) {
      if (message?.id !== undefined) {
        write({
          jsonrpc: "2.0",
          id: message.id,
          error: { code: -32603, message: error instanceof Error ? error.message : String(error) },
        })
      }
    }
  })()
  pending.add(job)
  void job.finally(() => pending.delete(job))
})

process.stderr.write(
  `ui-sdk-page MCP ready（stdio · 桥 ${bridgeUrl}${target ? ` · 目标 ${target}` : ""}）\n`,
)
