import { randomUUID } from "node:crypto"
import { createServer } from "node:http"
import type { IncomingMessage, ServerResponse } from "node:http"
import { createMcpServer } from "./mcp"
import { connectRemotePage } from "./remote"
import type {
  McpAuthRequest,
  McpServer,
  McpServerOptions,
  PageGateway,
} from "./types"

/**
 * MCP 的 Streamable HTTP 传输：一条 `POST /mcp` 收一条 JSON-RPC，回一条。
 *
 * 协议本身在 `./mcp`，这一层只做三件事：把请求变成 `McpAuthRequest`、
 * 发 `Mcp-Session-Id`、按 `Accept` 选 JSON 还是 SSE。
 *
 * 两种用法：`createMcpHttpHandler` 把 `handle` 挂到已有的 HTTP server 上
 * （桥就是这么接的，一个端口同时服务页面和 MCP）；`createHttpMcpServer`
 * 自己监听一个端口。后者绑非回环地址必须给 `authenticate`，否则拒绝启动。
 */
export interface McpHttpOptions extends McpServerOptions {
  /** 默认 `/mcp`；挂到别的 server 上时按这个完整路径匹配。 */
  path?: string
  /** 允许的浏览器来源；空数组表示不校验，只适合回环。 */
  origins?: readonly string[]
  /** 请求体上限，默认 1 MB。 */
  maxBodyBytes?: number
}

export interface McpHttpHandler {
  readonly server: McpServer
  readonly path: string
  /** 交给宿主 server 的路由入口；状态码与响应体都由它写。 */
  handle(request: IncomingMessage, response: ServerResponse): Promise<void>
  close(): Promise<void>
}

export interface HttpMcpOptions extends McpHttpOptions {
  host: string
  port: number
}

export interface HttpMcpAddress {
  host: string
  port: number
  path: string
}

export interface HttpMcpHandle {
  readonly server: McpServer
  readonly address: HttpMcpAddress
  listen(): Promise<HttpMcpAddress>
  close(): Promise<void>
}

/**
 * 一行起服务：HTTP 传输 + 回环桥，和 `runStdioServer` 对称。
 *
 * `token` 是**桥**的 token，不是 MCP 侧的 Bearer；MCP 的身份走 `authenticate`。
 * 一个进程只连一个页面（`target` 在启动时固定）——要多页就多起一个实例。
 */
export interface HttpServerOptions extends Partial<McpHttpOptions> {
  /** 监听地址。非回环地址必须配 `authenticate`，否则构造时抛错。 */
  host: string
  /** 监听端口；传 0 让系统挑。 */
  port: number
  /** 桥的调用地址。**必填**：包不写默认 IP / 端口，也不读环境变量。 */
  bridgeUrl: string
  /** 桥要求 token 时填同一个值。 */
  token?: string
  /** 桥上有多个页面时按 id / URL 片段 / 标题挑一个。 */
  target?: string
  timeoutMs?: number
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "0:0:0:0:0:0:0:1"])
const DEFAULT_PATH = "/mcp"
const DEFAULT_MAX_BODY = 1024 * 1024

type Json = Record<string, unknown>

export function createMcpHttpHandler(options: McpHttpOptions): McpHttpHandler {
  const path = options.path ?? DEFAULT_PATH
  const origins = [...(options.origins ?? [])]
  const limit = options.maxBodyBytes ?? DEFAULT_MAX_BODY

  const server = createMcpServer(options)
  const sessions = new Set<string>()

  const originAllowed = (origin?: string) =>
    !origin || origins.length === 0 || origins.includes(origin)

  function send(
    response: ServerResponse,
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
  ): void {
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

  function rpcError(
    response: ServerResponse,
    status: number,
    code: number,
    message: string,
  ): void {
    send(response, status, { jsonrpc: "2.0", id: null, error: { code, message } })
  }

  async function readBody(request: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = []
      let size = 0
      request.on("data", (chunk: Buffer) => {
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

  function authOf(request: IncomingMessage, sessionId?: string): McpAuthRequest {
    const headers: Record<string, string> = {}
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

  async function respond(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)
    const origin = request.headers.origin

    if (!originAllowed(origin)) {
      rpcError(response, 403, -32000, "来源不被允许。")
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

    if (url.pathname !== path) {
      rpcError(response, 404, -32000, "路径不对。")
      return
    }

    if (request.method !== "POST") {
      // 无状态模式不开服务端推送流：GET 与 DELETE 一律拒绝。
      send(
        response,
        405,
        { jsonrpc: "2.0", id: null, error: { code: -32000, message: "只支持 POST。" } },
        { allow: "POST, OPTIONS" },
      )
      return
    }

    if (!/^application\/json\b/i.test(String(request.headers["content-type"] ?? ""))) {
      rpcError(response, 415, -32000, "Content-Type 必须是 application/json。")
      return
    }

    const header = request.headers["mcp-session-id"]
    const sessionId = Array.isArray(header) ? header[0] : header
    if (sessionId && !sessions.has(sessionId)) {
      rpcError(response, 404, -32000, "会话不存在或已过期，请重新 initialize。")
      return
    }

    let text: string
    try {
      text = await readBody(request)
    } catch (error) {
      const status = (error as { status?: number }).status ?? 400
      rpcError(response, status, -32700, error instanceof Error ? error.message : "读不到请求体。")
      return
    }

    let message: unknown
    try {
      message = JSON.parse(text)
    } catch {
      rpcError(response, 400, -32700, "请求体不是 JSON。")
      return
    }
    if (Array.isArray(message)) {
      rpcError(response, 400, -32600, "不支持批量请求：一条一条发。")
      return
    }

    const method = (message as Json)?.method
    let answer: unknown
    try {
      answer = await server.handle(message, authOf(request, sessionId))
    } catch (error) {
      rpcError(response, 500, -32603, error instanceof Error ? error.message : "内部错误。")
      return
    }

    const issued = method === "initialize" ? (sessionId ?? `mcp-${randomUUID()}`) : sessionId
    if (method === "initialize" && issued) {
      sessions.add(issued)
    }
    const headers: Record<string, string> = issued ? { "mcp-session-id": issued } : {}

    if (answer == null) {
      // 通知没有响应体。
      send(response, 202, undefined, headers)
      return
    }

    const accept = String(request.headers.accept ?? "")
    if (accept.includes("text/event-stream")) {
      response.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-store",
        ...headers,
      })
      response.end(`event: message\ndata: ${JSON.stringify(answer)}\n\n`)
      return
    }

    send(response, 200, answer, headers)
  }

  return {
    server,
    path,
    handle: respond,
    close: () => server.close(),
  }
}

/**
 * 独立监听一个端口：`createHttpMcpServer({ host, port, ... })`。
 * 只需一个入口时用它；已经有 HTTP server（比如桥）就用 `createMcpHttpHandler`。
 */
export function createHttpMcpServer(options: HttpMcpOptions): HttpMcpHandle {
  const host = options.host

  if (!LOOPBACK.has(host) && !options.authenticate) {
    throw new Error(
      `绑定 ${host} 时必须提供 authenticate：默认不把页面暴露到回环之外。`,
    )
  }

  const handler = createMcpHttpHandler(options)
  const address: HttpMcpAddress = { host, port: options.port, path: handler.path }

  const http = createServer((request, response) => {
    handler.handle(request, response).catch((error: unknown) => {
      if (response.writableEnded) {
        return
      }
      response.writeHead(500, { "content-type": "application/json; charset=utf-8" })
      response.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32603, message: error instanceof Error ? error.message : "内部错误。" },
        }),
      )
    })
  })

  http.on("clientError", (_error, socket) => {
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n")
  })

  let listening = false

  return {
    server: handler.server,
    address,
    async listen() {
      if (listening) {
        return address
      }
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => {
          http.off("listening", onListening)
          reject(error)
        }
        const onListening = () => {
          http.off("error", onError)
          resolve()
        }
        http.once("error", onError)
        http.once("listening", onListening)
        http.listen(options.port, host)
      })
      const bound = http.address()
      if (bound && typeof bound === "object") {
        address.port = bound.port
      }
      listening = true
      return address
    },
    async close() {
      if (listening) {
        await new Promise<void>((resolve) => {
          http.close(() => resolve())
          // fetch 会复用连接，只 close() 会等空闲的 keep-alive 自己断开。
          http.closeIdleConnections()
        })
        listening = false
      }
      await handler.close()
    },
  }
}

/** 参考 HTTP 入口：`runHttpMcpServer(options)`。与 `runStdioServer` 同源，只是换了传输。 */
export function runHttpMcpServer(options: HttpServerOptions): HttpMcpHandle {
  let page: PageGateway | null = null

  const open = () => {
    page ??= connectRemotePage({
      url: options.bridgeUrl,
      ...(options.token ? { token: options.token } : {}),
      ...(options.target ? { target: options.target } : {}),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    })
    return page
  }

  const handle = createHttpMcpServer({
    ...options,
    resolvePage: options.resolvePage ?? (() => open()),
  })

  return {
    server: handle.server,
    address: handle.address,
    listen: () => handle.listen(),
    async close() {
      await handle.close()
      page?.close?.()
      page = null
    },
  }
}
