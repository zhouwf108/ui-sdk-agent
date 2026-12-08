#!/usr/bin/env node
/**
 * 本机服务示例：页面桥 + 可选 MCP over HTTP。
 *
 * 这个文件是**调用方**的代码，不是驱动包的一部分：它展示「宿主怎么把包的契约
 * 接起来」，Node 只是其中一种实现。线协议见 packages/agent-driver/docs/protocol.md。
 *
 *   node scripts/server.mjs          只起桥（WS + /agent），MCP 走 scripts/mcp-stdio.mjs
 *   node scripts/server.mjs --mcp    桥 + POST /mcp 同端口，一个进程服务两者
 *
 * 一个端口上的三样东西：
 *   ws://host:port/__agent   页面连进来
 *   http://host:port/agent   调用页面（GET /agent/status、POST /agent）
 *   http://host:port/mcp     MCP over Streamable HTTP（仅 --mcp）
 *
 * 环境变量：
 *   AGENT_BRIDGE_HOST     默认 127.0.0.1（只绑回环；绑别的地址必须自己加 authenticate）
 *   AGENT_BRIDGE_PORT     默认 5174
 *   AGENT_BRIDGE_PATH     WS 路径，默认 /__agent
 *   AGENT_BRIDGE_TOKEN    设置了就要求 token（WS 用 ?token=，HTTP 用 Bearer）
 *   AGENT_BRIDGE_ORIGINS  允许的页面来源，逗号分隔；默认本机 5173 / 4173
 *   AGENT_BRIDGE_TIMEOUT  单次调用超时，毫秒，默认 320000（要长于确认框的 5 分钟）
 *
 *   UI_SDK_MCP_PATH       MCP 路径，默认 /mcp（--mcp 时生效）
 *   UI_SDK_MCP_TOKEN      设置了就要求 Authorization: Bearer <token>（不是桥的 token）
 *   UI_SDK_MCP_ORIGINS    MCP 允许的浏览器来源，默认与 AGENT_BRIDGE_ORIGINS 相同；* 表示不校验
 *   UI_SDK_BRIDGE_TARGET  MCP 操作哪个页面；缺省用最后连上的那个
 */
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"
import { WebSocketServer } from "ws"
import { createMcpServer } from "@ui-sdk-agent/driver/mcp"

const args = process.argv.slice(2)
const withMcp = args.includes("--mcp")

const host = process.env.AGENT_BRIDGE_HOST ?? "127.0.0.1"
const port = Number(process.env.AGENT_BRIDGE_PORT ?? 5174)
const wsPath = process.env.AGENT_BRIDGE_PATH ?? "/__agent"
const token = process.env.AGENT_BRIDGE_TOKEN ?? ""
const timeoutMs = Number(process.env.AGENT_BRIDGE_TIMEOUT ?? 320_000)
const origins = (
  process.env.AGENT_BRIDGE_ORIGINS ??
  "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)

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
const BODY_LIMIT = 1_000_000

const log = (message) => process.stderr.write(`[server] ${message}\n`)

if (!LOOPBACK.has(host) && !token) {
  log(`绑 ${host} 时桥必须设 AGENT_BRIDGE_TOKEN（或自己加 authenticate），否则拒绝启动。`)
  process.exit(1)
}
if (withMcp && !LOOPBACK.has(host) && !mcpToken) {
  log(`绑 ${host} 时 /mcp 必须设 UI_SDK_MCP_TOKEN，否则拒绝启动。`)
  process.exit(1)
}

// ── 页面注册表 ───────────────────────────────────────────────

/** @type {Map<string, {socket: import("ws").WebSocket, meta: object, pending: Map<number, object>, state: object}>} */
const pages = new Map()
let pageSeq = 0
let callSeq = 0

const IDLE = { phase: "idle", task: null, depth: 0, run: null, waiting: null, revision: 0 }

const originAllowed = (origin) => !origin || origins.length === 0 || origins.includes(origin)

function pick(target) {
  const all = [...pages.values()]
  if (!target) {
    return all[all.length - 1]
  }
  const needle = target.toLowerCase()
  return (
    pages.get(target) ??
    all.find(
      (entry) =>
        entry.meta.url.toLowerCase().includes(needle) ||
        entry.meta.title.toLowerCase().includes(needle),
    )
  )
}

function forward(entry, method, callArgs) {
  const id = ++callSeq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      entry.pending.delete(id)
      reject(Object.assign(new Error(`页面 ${entry.meta.id} 在 ${timeoutMs}ms 内没有响应。`), { code: "timeout" }))
    }, timeoutMs)
    entry.pending.set(id, { resolve, reject, timer })
    entry.socket.send(JSON.stringify({ id, method, args: callArgs }))
  })
}

/** 把页面包成 `PageGateway`，给同进程里的 MCP 用；`state()` 同步，只读缓存。 */
function gateway(entry) {
  const refresh = () => {
    void forward(entry, "state", {})
      .then((state) => {
        entry.state = state
        entry.meta.state = state
      })
      .catch(() => {})
  }

  return {
    snapshot: () => forward(entry, "snapshot", {}),
    query: (input) => forward(entry, "query", input),
    async act(input, options) {
      // signal 不可序列化，取消交给调用方的超时。
      const { signal, ...rest } = options ?? {}
      void signal
      const outcome = await forward(entry, "act", { ...input, options: rest })
      refresh()
      return outcome
    },
    observe: (options) => forward(entry, "observe", { clear: options?.clear === true }),
    wait: (condition, options) =>
      forward(entry, "wait", { condition, options: { ...options, signal: undefined } }),
    async task(op, label) {
      const status = await forward(entry, "task", { op, ...(label ? { label } : {}) })
      refresh()
      return status
    },
    state: () => entry.state,
  }
}

// ── MCP over HTTP（仅 --mcp）────────────────────────────────

const mcp = withMcp
  ? createMcpServer({
      resolvePage: () => {
        const entry = pick(mcpTarget || undefined)
        return entry ? gateway(entry) : null
      },
      ...(mcpToken
        ? {
            authenticate: (request) =>
              request.token === mcpToken ? { id: "ui-sdk-mcp", name: "mcp client" } : null,
          }
        : {}),
    })
  : null

const sessions = new Set()

function mcpSend(response, status, body, headers = {}) {
  if (response.writableEnded) {
    return
  }
  if (body === undefined) {
    response.writeHead(status, headers)
    response.end()
    return
  }
  const text = JSON.stringify(body)
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": String(Buffer.byteLength(text)),
    ...headers,
  })
  response.end(text)
}

function mcpError(response, status, code, message) {
  mcpSend(response, status, { jsonrpc: "2.0", id: null, error: { code, message } })
}

function readBody(request, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on("data", (chunk) => {
      size += chunk.length
      if (size > limit) {
        // 不 destroy：还要把 413 写回去；停掉收集，把剩余字节读空。
        request.removeAllListeners("data")
        request.resume()
        reject(Object.assign(new Error("请求体太大"), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    request.on("error", reject)
  })
}

function authOf(request, sessionId) {
  const headers = {}
  for (const [key, value] of Object.entries(request.headers)) {
    if (typeof value === "string") {
      headers[key.toLowerCase()] = value
    }
  }
  const bearer = /^Bearer\s+(.+)$/i.exec(headers.authorization ?? "")
  return {
    transport: "http",
    headers,
    ...(bearer ? { token: bearer[1].trim() } : {}),
    ...(sessionId ? { sessionId } : {}),
  }
}

async function handleMcp(request, response) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)
  const origin = request.headers.origin
  const allowed = !origin || mcpOrigins.length === 0 || mcpOrigins.includes(origin)

  if (!allowed) {
    mcpError(response, 403, -32000, "来源不被允许。")
    return
  }
  if (origin) {
    response.setHeader("access-control-allow-origin", origin)
    response.setHeader("vary", "origin")
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type, authorization, mcp-session-id, accept",
      "access-control-max-age": "600",
    })
    response.end()
    return
  }

  if (url.pathname !== mcpPath) {
    mcpError(response, 404, -32000, "路径不对。")
    return
  }

  if (request.method !== "POST") {
    // 无状态模式不开服务端推送流：GET 与 DELETE 一律拒绝。
    mcpSend(
      response,
      405,
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: "只支持 POST。" } },
      { allow: "POST, OPTIONS" },
    )
    return
  }

  if (!/^application\/json\b/i.test(String(request.headers["content-type"] ?? ""))) {
    mcpError(response, 415, -32000, "Content-Type 必须是 application/json。")
    return
  }

  const header = request.headers["mcp-session-id"]
  const sessionId = Array.isArray(header) ? header[0] : header
  if (sessionId && !sessions.has(sessionId)) {
    mcpError(response, 404, -32000, "会话不存在或已过期，请重新 initialize。")
    return
  }

  let text
  try {
    text = await readBody(request)
  } catch (error) {
    mcpError(response, error.status ?? 400, -32700, error.message ?? "读不到请求体。")
    return
  }

  let message
  try {
    message = JSON.parse(text)
  } catch {
    mcpError(response, 400, -32700, "请求体不是 JSON。")
    return
  }
  if (Array.isArray(message)) {
    mcpError(response, 400, -32600, "不支持批量请求：一条一条发。")
    return
  }

  let answer
  try {
    answer = await mcp.handle(message, authOf(request, sessionId))
  } catch (error) {
    mcpError(response, 500, -32603, error instanceof Error ? error.message : "内部错误。")
    return
  }

  const issued = message?.method === "initialize" ? (sessionId ?? `mcp-${randomUUID()}`) : sessionId
  if (message?.method === "initialize" && issued) {
    sessions.add(issued)
  }
  const headers = issued ? { "mcp-session-id": issued } : {}

  if (answer == null) {
    mcpSend(response, 202, undefined, headers)
    return
  }

  if (String(request.headers.accept ?? "").includes("text/event-stream")) {
    response.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    })
    response.end(`event: message\ndata: ${JSON.stringify(answer)}\n\n`)
    return
  }

  mcpSend(response, 200, answer, headers)
}

// ── HTTP ────────────────────────────────────────────────────

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)
  const reply = (status, body) => {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8" })
    response.end(JSON.stringify(body))
  }

  if (request.method === "GET" && url.pathname === "/agent/status") {
    return reply(200, {
      connected: pages.size > 0,
      pages: [...pages.values()].map((entry) => entry.meta),
      token: token ? "required" : "off",
      origins,
    })
  }

  if (mcp && url.pathname === mcpPath) {
    await handleMcp(request, response)
    return
  }

  if (request.method !== "POST" || url.pathname !== "/agent") {
    return reply(404, { error: "用 POST /agent 调用，GET /agent/status 看状态。" })
  }

  if (token && request.headers.authorization !== `Bearer ${token}`) {
    return reply(401, { error: "缺少或错误的 token。" })
  }

  if (!originAllowed(request.headers.origin)) {
    return reply(403, { error: `来源 ${request.headers.origin} 不在允许列表里。` })
  }

  let payload
  try {
    payload = JSON.parse(await readBody(request))
  } catch (error) {
    return reply(error.status ?? 400, { error: error.message ?? "请求体不是合法 JSON。" })
  }

  const entry = pick(payload?.target)
  if (!entry) {
    return reply(503, { error: "还没有页面连上来。" })
  }
  if (!payload.method) {
    return reply(400, { error: "缺少 method。" })
  }

  try {
    const result = await forward(entry, payload.method, payload.args)
    return reply(200, { ok: true, page: entry.meta.id, result })
  } catch (error) {
    return reply(200, {
      ok: false,
      page: entry.meta.id,
      error: {
        code: error.code ?? "invalid",
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }
})

server.on("clientError", (_error, socket) => {
  socket.end("HTTP/1.1 400 Bad Request\r\n\r\n")
})

// ── WebSocket ───────────────────────────────────────────────

const wss = new WebSocketServer({ noServer: true })

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)
  const reject = (status, message) => {
    socket.write(`HTTP/1.1 ${status}\r\n\r\n${message}`)
    socket.destroy()
  }

  if (url.pathname !== wsPath) {
    return reject("404 Not Found", "路径不对")
  }
  if (token && url.searchParams.get("token") !== token) {
    return reject("401 Unauthorized", "token 不对")
  }
  if (!originAllowed(request.headers.origin)) {
    return reject("403 Forbidden", "来源不被允许")
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request)
  })
})

wss.on("connection", (socket) => {
  const id = `page-${++pageSeq}`
  const meta = { id, url: "", title: "", connectedAt: Date.now() }
  const entry = { socket, meta, pending: new Map(), state: IDLE }
  pages.set(id, entry)
  log(`页面连上：${id}`)

  socket.on("message", (raw) => {
    let payload
    try {
      payload = JSON.parse(String(raw))
    } catch {
      return
    }

    if (payload.type === "ready") {
      if (typeof payload.url === "string") {
        meta.url = payload.url
      }
      if (typeof payload.title === "string") {
        meta.title = payload.title
      }
      return
    }

    if (payload.id === undefined) {
      return
    }
    const pending = entry.pending.get(payload.id)
    if (!pending) {
      return
    }
    clearTimeout(pending.timer)
    entry.pending.delete(payload.id)

    if (payload.ok) {
      pending.resolve(payload.result)
      return
    }
    const error = payload.error ?? {}
    pending.reject(
      Object.assign(new Error(error.message ?? "页面返回失败"), { code: error.code ?? "invalid" }),
    )
  })

  socket.on("close", () => {
    pages.delete(id)
    for (const pending of entry.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(Object.assign(new Error(`页面 ${id} 已断开。`), { code: "no-page" }))
    }
    entry.pending.clear()
    log(`页面断开：${id}`)
  })
})

// ── 启动 ────────────────────────────────────────────────────

await new Promise((resolve, reject) => {
  server.once("error", (error) => {
    if (error.code === "EADDRINUSE") {
      reject(
        new Error(
          `端口 ${host}:${port} 已被占用：先停掉正在跑的实例，或设 AGENT_BRIDGE_PORT 换一个。`,
        ),
      )
      return
    }
    reject(error)
  })
  server.listen(port, host, resolve)
}).catch((error) => {
  log(error instanceof Error ? error.message : String(error))
  process.exit(1)
})

const bound = server.address()
const actualPort = typeof bound === "object" && bound ? bound.port : port
log(
  `HTTP http://${host}:${actualPort}/agent · WS ws://${host}:${actualPort}${wsPath}` +
    `${mcp ? ` · MCP http://${host}:${actualPort}${mcpPath}` : ""}` +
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
    for (const entry of pages.values()) {
      entry.socket.terminate()
    }
    pages.clear()
    wss.close()
    server.closeAllConnections()
    await new Promise((resolve) => server.close(() => resolve()))
    process.exit(0)
  })
}
