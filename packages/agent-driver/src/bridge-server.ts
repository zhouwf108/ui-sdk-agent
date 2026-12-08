/// <reference types="node" />
import { createServer } from "node:http"
import { WebSocketServer, type WebSocket } from "ws"
import { DriverError } from "./errors"
import type {
  ActInput,
  ActOptions,
  ActOutcome,
  BridgeMethod,
  BridgePageInfo,
  BridgeServer,
  BridgeServerOptions,
  DriverErrorCode,
  DriverState,
  ObservedChange,
  PageGateway,
  QueryInput,
  QueryResult,
  SnapshotResult,
  WaitCondition,
  WaitOptions,
  WaitResult,
} from "./types"

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"])

const CODES = new Set<string>([
  "timeout",
  "needs-person",
  "refused",
  "denied",
  "no-page",
  "invalid",
  "disposed",
])

const asCode = (value: unknown): DriverErrorCode =>
  typeof value === "string" && CODES.has(value) ? (value as DriverErrorCode) : "invalid"

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
  timer: ReturnType<typeof setTimeout>
}

type Entry = {
  socket: WebSocket
  meta: BridgePageInfo
  pending: Map<number | string, Pending>
  /** 最后一次已知状态：`PageGateway.state()` 是同步的，只能读缓存。 */
  state: DriverState
}

const IDLE: DriverState = {
  phase: "idle",
  task: null,
  depth: 0,
  run: null,
  waiting: null,
  revision: 0,
}

/**
 * 桥服务端：页面连进来，调用方走 HTTP。
 *
 * **监听地址、端口、允许的来源都由调用方传入**：包不默认 `127.0.0.1:5174`，
 * 也不读环境变量——那是启动脚本的部署策略。包只保留自己的安全底线：
 * 绑非回环地址没有 `authenticate` 就拒绝启动，不是「默认放行 + 文档提醒」。
 */
export function createBridgeServer(options: BridgeServerOptions): BridgeServer {
  const host = options.host
  const port = options.port
  const path = options.path ?? "/__agent"
  const origins = [...options.origins]
  const token = options.token ?? ""
  const timeoutMs = options.timeoutMs ?? 320_000

  if (!LOOPBACK.has(host) && !options.authenticate) {
    throw new Error(
      `绑定 ${host} 时必须提供 authenticate：默认不把页面暴露到回环之外。`,
    )
  }

  const pages = new Map<string, Entry>()
  let pageSeq = 0
  let callSeq = 0

  const originAllowed = (origin?: string) =>
    !origin || origins.length === 0 || origins.includes(origin)

  function pick(target?: string): Entry | undefined {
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

  function forward(entry: Entry, method: BridgeMethod, args: unknown): Promise<unknown> {
    const id = ++callSeq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        entry.pending.delete(id)
        reject(new DriverError("timeout", `页面 ${entry.meta.id} 在 ${timeoutMs}ms 内没有响应。`))
      }, timeoutMs)
      entry.pending.set(id, { resolve, reject, timer })
      entry.socket.send(JSON.stringify({ id, method, args }))
    })
  }

  /**
   * 页面的本地网关：与 `connectRemotePage` 同一个形状，但直接走 `forward`，
   * 省掉一跳 HTTP——挂在同一进程里的 MCP 路由就用它拿页面。
   */
  function gateway(entry: Entry): PageGateway {
    const refresh = () => {
      void forward(entry, "state", {})
        .then((state) => {
          entry.state = state as DriverState
          entry.meta.state = entry.state
        })
        .catch(() => {
          /* 读状态失败不打断业务调用 */
        })
    }

    return {
      snapshot: () => forward(entry, "snapshot", {}) as Promise<SnapshotResult>,
      query: (input: QueryInput) => forward(entry, "query", input) as Promise<QueryResult>,
      async act(input: ActInput, options?: ActOptions) {
        // 同 `connectRemotePage`：signal 不可序列化，取消交给调用方的超时。
        const { signal, ...rest } = options ?? {}
        void signal
        const outcome = (await forward(entry, "act", { ...input, options: rest })) as ActOutcome
        refresh()
        return outcome
      },
      observe: (options) =>
        forward(entry, "observe", { clear: options?.clear === true }) as Promise<ObservedChange[]>,
      wait: (condition: WaitCondition, options?: WaitOptions) =>
        forward(entry, "wait", {
          condition,
          options: { ...options, signal: undefined },
        }) as Promise<WaitResult>,
      async task(op, label) {
        const status = (await forward(entry, "task", { op, ...(label ? { label } : {}) })) as {
          open: boolean
          label: string
          depth: number
          ageMs: number
        }
        refresh()
        return status
      },
      state: () => entry.state,
    }
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)
    const reply = (status: number, body: unknown) => {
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

    const route = options.routes?.find((item) => item.path === url.pathname)
    if (route) {
      await route.handle(request, response)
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

    if (options.authenticate) {
      const ok = await options.authenticate({
        ...(request.headers.origin === undefined ? {} : { origin: request.headers.origin }),
        token: request.headers.authorization?.replace(/^Bearer\s+/i, ""),
        ...(request.socket.remoteAddress === undefined
          ? {}
          : { address: request.socket.remoteAddress }),
      })
      if (!ok) {
        return reply(403, { error: "未通过身份校验。" })
      }
    }

    let body = ""
    for await (const chunk of request) {
      body += chunk
      if (body.length > 1_000_000) {
        return reply(413, { error: "请求体过大。" })
      }
    }

    let payload: { method?: BridgeMethod; args?: unknown; target?: string }
    try {
      payload = body ? (JSON.parse(body) as typeof payload) : {}
    } catch {
      return reply(400, { error: "请求体不是合法 JSON。" })
    }

    const entry = pick(payload.target)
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
          code: error instanceof DriverError ? error.code : "invalid",
          message: error instanceof Error ? error.message : String(error),
        },
      })
    }
  })

  const wss = new WebSocketServer({ noServer: true })

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`)
    const reject = (status: string, message: string) => {
      socket.write(`HTTP/1.1 ${status}\r\n\r\n${message}`)
      socket.destroy()
    }

    if (url.pathname !== path) {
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
    const meta: BridgePageInfo = { id, url: "", title: "", connectedAt: Date.now() }
    const entry: Entry = { socket, meta, pending: new Map(), state: IDLE }
    pages.set(id, entry)
    options.onPage?.({ type: "open", page: meta })

    socket.on("message", (raw) => {
      let payload: Record<string, unknown>
      try {
        payload = JSON.parse(String(raw)) as Record<string, unknown>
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
      const key = payload.id as number | string
      const pending = entry.pending.get(key)
      if (!pending) {
        return
      }
      clearTimeout(pending.timer)
      entry.pending.delete(key)

      if (payload.ok) {
        pending.resolve(payload.result)
        return
      }
      const error = payload.error as { code?: unknown; message?: unknown } | undefined
      pending.reject(
        new DriverError(
          asCode(error?.code),
          typeof error?.message === "string" ? error.message : "页面返回失败",
        ),
      )
    })

    socket.on("close", () => {
      pages.delete(id)
      for (const pending of entry.pending.values()) {
        clearTimeout(pending.timer)
        pending.reject(new DriverError("no-page", `页面 ${id} 已断开。`))
      }
      entry.pending.clear()
      options.onPage?.({ type: "close", page: meta })
    })
  })

  return {
    get status() {
      return {
        connected: pages.size > 0,
        pages: [...pages.values()].map((entry) => entry.meta),
        token: token ? ("required" as const) : ("off" as const),
        origins,
      }
    },

    page(target?: string) {
      const entry = pick(target)
      return entry ? gateway(entry) : null
    },

    listen() {
      return new Promise((resolve, reject) => {
        server.once("error", reject)
        server.listen(port, host, () => {
          const address = server.address()
          resolve({ host, port: typeof address === "object" && address ? address.port : port })
        })
      })
    },

    async close() {
      for (const entry of pages.values()) {
        entry.socket.terminate()
      }
      pages.clear()
      wss.close()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
