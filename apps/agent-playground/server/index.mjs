#!/usr/bin/env node
/**
 * agent 服务：4 个端点，一个进程。
 *
 *   GET  /api/health           模型与 catalog 概况（dev.mjs 靠它判断就绪）
 *   POST /api/chat             SSE：一句话 → 文本 + A2UI 消息
 *   POST /api/action           SSE：界面动作 → 模型回写
 *   POST /api/agent-function   JSON：callAgentFunction → agentFunctionResponse
 *
 * 为什么用原生 http 而不是 Express：这里只有 4 条路由、没有中间件生态需求，
 * 而 SSE 恰恰是框架最容易"帮你缓冲"的地方 —— 手写 WriteHead 最省心。
 *
 * 环境变量见 .env.example；端口 5181，由前端 dev server（5180）反向代理过来。
 */
import { createServer } from "node:http"
import { negotiateCatalogs, PROTOCOL_VERSION, summarizeCatalogs } from "./catalogs.mjs"
import { Conversations } from "./conversation.mjs"
import { runAgentFunction } from "./functions.mjs"
import { createModel } from "./model.mjs"
import { runTurn } from "./turn.mjs"

const HOST = process.env.AGENT_PLAYGROUND_HOST ?? "127.0.0.1"
const PORT = Number(process.env.AGENT_PLAYGROUND_PORT ?? 5181)
const BODY_LIMIT = 4_000_000

const model = createModel()
const conversations = new Conversations()
const log = (message) => process.stderr.write(`[agent] ${message}\n`)

log(
  `模型：${model.kind}` +
    (model.kind === "openai-compatible" ? ` · ${model.endpoint} · ${model.models.join(" / ")}` : "（未配置 key）"),
)

/* ── 基础设施 ───────────────────────────────────────────────────────── */

const ORIGINS = new Set([
  "http://localhost:5180",
  "http://127.0.0.1:5180",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
])

function applyCors(request, response) {
  const origin = request.headers.origin
  if (origin && (ORIGINS.has(origin) || process.env.AGENT_PLAYGROUND_ALLOW_ANY === "1")) {
    response.setHeader("access-control-allow-origin", origin)
    response.setHeader("vary", "origin")
    response.setHeader("access-control-allow-headers", "content-type")
    response.setHeader("access-control-allow-methods", "GET, POST, OPTIONS")
  }
}

function readBody(request, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on("data", (chunk) => {
      size += chunk.length
      if (size > limit) {
        request.removeAllListeners("data")
        request.resume()
        reject(Object.assign(new Error("请求体太大"), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })
    request.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8")
      if (!text) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(Object.assign(new Error("请求体不是 JSON"), { status: 400 }))
      }
    })
    request.on("error", reject)
  })
}

/** SSE 通道：一次 write 一条事件，出错就结束。 */
function openEventStream(request, response) {
  response.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    connection: "keep-alive",
    // 走代理时这一条很关键：nginx / vite 的某些配置会攒够一块才发，流式就没了。
    "x-accel-buffering": "no",
  })

  let closed = false
  request.on("close", () => {
    closed = true
  })

  return {
    send(event, data) {
      if (closed || response.writableEnded) return
      response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    },
    end() {
      if (!response.writableEnded) response.end()
    },
    get closed() {
      return closed
    },
  }
}

function sendJson(response, status, body) {
  const text = JSON.stringify(body)
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": String(Buffer.byteLength(text)),
  })
  response.end(text)
}

/**
 * 每轮都重新协商 catalog。
 *
 * 不缓存的原因：宿主可能在中途 `addCatalog()`（开发时几乎必然发生，改一个组件就重载），
 * 而 catalog 集合一变，会话里的 surface 就得重建 —— 缓存会让这件事悄无声息地错下去。
 */
function prepare(payload) {
  const { catalogs, declared } = negotiateCatalogs(payload.capabilities)
  const conversationId = String(payload.conversationId ?? "default")
  const session = conversations.open(conversationId, catalogs)
  return { catalogs, declared, session, conversationId }
}

/* ── 路由 ───────────────────────────────────────────────────────────── */

async function handleChat(request, response, payload) {
  const { catalogs, session, conversationId } = prepare(payload)
  const stream = openEventStream(request, response)

  await runTurn({
    session,
    catalogs,
    model,
    modelName: model.resolve(payload.model),
    turn: { kind: "chat", text: String(payload.message ?? "") },
    send: stream.send,
    isAborted: () => stream.closed,
  })

  log(`chat · ${conversationId} · ${session.surfaces.size} 张 surface`)
  stream.end()
}

async function handleAction(request, response, payload) {
  const { catalogs, session, conversationId } = prepare(payload)
  const stream = openEventStream(request, response)

  await runTurn({
    session,
    catalogs,
    model,
    modelName: model.resolve(payload.model),
    // 协议里 `sendDataModel` 的语义是「渲染器把数据模型随动作带回来」，官方信道是
    // `rendererDataModel`（`{ version, surfaces }`）。`@a2ui/agent` 0.4.0 还不吃这条
    // 消息，所以这里先作为请求体里的一等字段随动作一起给模型看。
    turn: { kind: "action", action: payload.action ?? {}, dataModel: payload.dataModel },
    send: stream.send,
    isAborted: () => stream.closed,
  })

  log(`action · ${conversationId} · ${String(payload.action?.name ?? "")}`)
  stream.end()
}

const server = createServer(async (request, response) => {
  applyCors(request, response)

  if (request.method === "OPTIONS") {
    response.writeHead(204)
    response.end()
    return
  }

  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)

  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      protocolVersion: PROTOCOL_VERSION,
      model: model.describe(),
      // 未带能力声明时只报 agent 自己注册的 baseline；自定义 catalog 由渲染器声明。
      catalogs: summarizeCatalogs(negotiateCatalogs(undefined).catalogs),
      sessions: conversations.size,
      running: process.uptime().toFixed(1),
    })
    return
  }

  if (request.method !== "POST") {
    sendJson(response, 404, { error: "用 POST /api/chat、/api/action、/api/agent-function；GET /api/health 看状态。" })
    return
  }

  let payload
  try {
    payload = await readBody(request)
  } catch (error) {
    sendJson(response, error.status ?? 400, { error: error.message })
    return
  }

  if (url.pathname === "/api/agent-function") {
    // 前端发来的是协议原文（`toWireMessage()` 的结果），这里只取需要的那一段。
    const body = payload.message?.callAgentFunction ?? {}
    const result = runAgentFunction(body)
    log(`function · ${String(body.callFunction?.["@call"] ?? "")} · ${result.error ? "失败" : "成功"}`)
    sendJson(response, 200, result)
    return
  }

  if (url.pathname === "/api/chat") {
    await handleChat(request, response, payload)
    return
  }

  if (url.pathname === "/api/action") {
    await handleAction(request, response, payload)
    return
  }

  sendJson(response, 404, { error: `没有这个端点：${url.pathname}` })
})

server.on("clientError", (_error, socket) => {
  socket.end("HTTP/1.1 400 Bad Request\r\n\r\n")
})

/**
 * 端口被占时给一句人话，别让 `EADDRINUSE` 裸着往上冒。
 *
 * 这个仓库里最常见的成因是"上一次的 dev 进程没退干净"——此时若不说明，前端只会看到
 * 一堆 `ECONNREFUSED 127.0.0.1:5181`，很难联想到"其实连的是别人"。
 */
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    log(`端口 ${PORT} 已被占用：可能是上一次的 agent 服务没退。结束它，或设 AGENT_PLAYGROUND_PORT 换一个端口。`)
  } else {
    log(`服务启动失败：${error.message}`)
  }
  process.exit(1)
})

server.listen(PORT, HOST, () => {
  log(`监听 http://${HOST}:${PORT}`)
})

let closing = false
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (closing) return
    closing = true
    server.closeAllConnections()
    server.close(() => process.exit(0))
  })
}
