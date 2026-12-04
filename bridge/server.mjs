#!/usr/bin/env node
/**
 * ui-sdk 页面桥服务（本地控制通道）。
 *
 * 页面连上来（WebSocket），调用方通过 HTTP 发指令，服务把指令转发进页面里的
 * window.agent，再把结果原样带回：
 *
 *   调用方 ──POST /agent──▶ 本服务 ──WS──▶ 页面 window.agent
 *
 * 为什么要一个独立进程：页面里的 JS 无法被外部直接调用。Vite 中间件只在 dev 有，
 * 这个服务不依赖 Vite，所以 dev 与生产都能用（生产就把它和静态站点一起跑）。
 *
 * 环境变量：
 *   AGENT_BRIDGE_HOST     默认 127.0.0.1（只绑回环）
 *   AGENT_BRIDGE_PORT     默认 5174
 *   AGENT_BRIDGE_PATH     WebSocket 路径，默认 /__agent
 *   AGENT_BRIDGE_TOKEN    设置了就要求 token（WS 用 ?token=，HTTP 用 Bearer）
 *   AGENT_BRIDGE_ORIGINS  允许的页面来源，逗号分隔；默认本机 5173 / 4173
 *   AGENT_BRIDGE_TIMEOUT  单次调用超时，毫秒，默认 320000（比确认框的 5 分钟再长一点）
 *
 * 安全边界（默认就很窄，别随手放宽）：
 *   - 只绑 127.0.0.1，外部网络进不来
 *   - WS 握手和 HTTP 请求都校验 Origin，挡住"某个网页偷偷连本机端口"的攻击
 *   - HTTP 不返回 Access-Control-Allow-Origin，浏览器页面读不到响应
 */
import { createServer } from "node:http"
import { WebSocketServer } from "ws"

const HOST = process.env.AGENT_BRIDGE_HOST ?? "127.0.0.1"
const PORT = Number(process.env.AGENT_BRIDGE_PORT ?? 5174)
const PATH = process.env.AGENT_BRIDGE_PATH ?? "/__agent"
const TOKEN = process.env.AGENT_BRIDGE_TOKEN ?? ""
/**
 * 一次调用等多久。带 data-agent-confirm 的步骤要等人点头，core 那边默认等
 * 5 分钟（createAgent({ timeout })），所以这里必须比它长，否则人还没点，
 * 桥就先报超时了——页面还在等，调用方却以为失败。
 */
const TIMEOUT = Number(process.env.AGENT_BRIDGE_TIMEOUT ?? 320000)
const ORIGINS = (
  process.env.AGENT_BRIDGE_ORIGINS ??
  "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)

const log = (message) => process.stderr.write(`[bridge] ${message}\n`)

/** 连着的页面，可以有多个（多个窗口/多个标签页）。 */
const pages = new Map()
let pageSeq = 0
let requestSeq = 0
const waiting = new Map()

/** 没有 Origin 的客户端（node、curl）不算跨站攻击面，token 才是它们的门。 */
const originAllowed = (origin) => !origin || ORIGINS.includes(origin)

/** 按 id、URL 片段或标题挑目标；不指定就用最近连上的那个。 */
function pick(target) {
  const all = [...pages.values()]
  if (!target) {
    return all.at(-1)
  }
  const needle = String(target).toLowerCase()
  return (
    pages.get(target) ??
    all.find(
      (entry) =>
        entry.meta.url.toLowerCase().includes(needle) ||
        entry.meta.title.toLowerCase().includes(needle),
    )
  )
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)

  const send = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" })
    response.end(JSON.stringify(body))
  }

  if (request.method === "GET" && url.pathname === "/agent/status") {
    return send(200, {
      connected: pages.size > 0,
      pages: [...pages.values()].map((entry) => entry.meta),
      token: TOKEN ? "required" : "off",
      origins: ORIGINS,
    })
  }

  if (request.method !== "POST" || url.pathname !== "/agent") {
    return send(404, { error: "用 POST /agent 调用，GET /agent/status 看状态。" })
  }

  if (TOKEN && request.headers.authorization !== `Bearer ${TOKEN}`) {
    return send(401, { error: "缺少或错误的 token。" })
  }

  // 网页的 fetch 会带 Origin；不校验的话，任意网站都能用 text/plain 往这里发指令。
  if (!originAllowed(request.headers.origin)) {
    return send(403, { error: `来源 ${request.headers.origin} 不在允许列表里。` })
  }

  let body = ""
  for await (const chunk of request) {
    body += chunk
    if (body.length > 1_000_000) {
      return send(413, { error: "请求体过大。" })
    }
  }

  let payload
  try {
    payload = body ? JSON.parse(body) : {}
  } catch {
    return send(400, { error: "请求体不是合法 JSON。" })
  }

  const target = pick(payload.target)
  if (!target) {
    return send(503, {
      error: `还没有页面连上来。打开应用页面，并确认它连的是 ws://${HOST}:${PORT}${PATH}。`,
    })
  }

  try {
    const result = await forward(target, payload.method, payload.args)
    return send(200, { ok: true, page: target.meta.id, result })
  } catch (error) {
    return send(200, { ok: false, page: target.meta.id, error: error.message })
  }
})

/** 把一次调用发给指定页面，等它回。 */
function forward(entry, method, args) {
  if (typeof method !== "string") {
    return Promise.reject(new Error("method 必须是字符串，如 snapshot、query、act、observe。"))
  }
  const id = ++requestSeq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id)
      reject(new Error(`调用 ${method} 超时（${TIMEOUT}ms）。页面可能卡在对话框里。`))
    }, TIMEOUT)
    waiting.set(id, {
      resolve: (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      reject: (error) => {
        clearTimeout(timer)
        reject(error)
      },
    })
    entry.socket.send(JSON.stringify({ id, method, args }))
  })
}

const wss = new WebSocketServer({ noServer: true })

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)

  if (url.pathname !== PATH) {
    socket.destroy()
    return
  }

  if (!originAllowed(request.headers.origin)) {
    log(`拒绝来源 ${request.headers.origin}（不在 AGENT_BRIDGE_ORIGINS 里）`)
    socket.destroy()
    return
  }

  if (TOKEN && url.searchParams.get("token") !== TOKEN) {
    log("拒绝 token 不匹配的连接")
    socket.destroy()
    return
  }

  wss.handleUpgrade(request, socket, head, (ws) => wss.emit("connection", ws, request))
})

wss.on("connection", (ws, request) => {
  const id = `page-${++pageSeq}`
  const entry = {
    socket: ws,
    meta: { id, url: "", title: "", origin: request.headers.origin ?? "", since: new Date().toISOString() },
  }
  pages.set(id, entry)
  log(`页面 ${id} 已连接（来源 ${entry.meta.origin || "无"}），当前 ${pages.size} 个`)

  ws.on("message", (raw) => {
    let message
    try {
      message = JSON.parse(String(raw))
    } catch {
      return
    }

    if (message.type === "ready") {
      entry.meta.url = message.url ?? ""
      entry.meta.title = message.title ?? ""
      log(`页面 ${id} 就绪：${entry.meta.title} ${entry.meta.url}`)
      return
    }

    const pending = waiting.get(message.id)
    if (!pending) {
      return
    }
    waiting.delete(message.id)
    if (message.ok) {
      pending.resolve(message.result)
    } else {
      pending.reject(new Error(message.error ?? "页面返回失败"))
    }
  })

  ws.on("close", () => {
    pages.delete(id)
    log(`页面 ${id} 已断开，剩余 ${pages.size} 个`)
  })
})

server.listen(PORT, HOST, () => {
  log(`监听 http://${HOST}:${PORT}`)
  log(`页面连 ws://${HOST}:${PORT}${PATH}；调用方 POST http://${HOST}:${PORT}/agent`)
  log(`token：${TOKEN ? "要求" : "未设置（本机任意进程都能调，生产环境请设 AGENT_BRIDGE_TOKEN）"}`)
  log(`允许的来源：${ORIGINS.join("、") || "无"}`)
})
