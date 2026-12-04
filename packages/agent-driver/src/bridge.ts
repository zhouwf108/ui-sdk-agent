import { DriverError, isDriverError } from "./errors"
import { localGateway } from "./gateway"
import type {
  BridgeCall,
  BridgeClient,
  BridgeClientOptions,
  BridgeMethod,
  DriverState,
  LocalDriver,
} from "./types"

const ALL_METHODS: BridgeMethod[] = [
  "snapshot",
  "query",
  "act",
  "observe",
  "task",
  "wait",
  "state",
]

/** 状态里带着 AbortSignal，过不去 JSON；出去之前把它拿掉。 */
function sanitize(state: DriverState): unknown {
  if (!state.waiting) {
    return state
  }
  const { signal, ...rest } = state.waiting
  void signal
  return { ...state, waiting: rest }
}

/**
 * 页面侧的桥客户端：把 driver 接到本机（或自建）的桥服务。
 *
 * 不在 dev 上做限制 —— 桥是部署方决定开不开的能力，不是构建期开关。
 * 页面这侧只负责连和应答；安全边界（回环、Origin、token）在服务端。
 */
export function attachBridge(page: LocalDriver, options: BridgeClientOptions): BridgeClient {
  const gateway = localGateway(page)
  const allowed = new Set<BridgeMethod>(options.methods ?? ALL_METHODS)
  const retryMs = options.retryMs ?? 3000

  let socket: WebSocket | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  const whereAmI = () =>
    options.announce
      ? options.announce()
      : { url: globalThis.location?.href ?? "", title: globalThis.document?.title ?? "" }

  let announce = () => {}

  async function dispatch(call: BridgeCall): Promise<unknown> {
    if (!allowed.has(call.method)) {
      throw new DriverError("invalid", `这条通道不允许调用 ${call.method}。`)
    }
    const args = (call.args ?? {}) as Record<string, unknown>

    switch (call.method) {
      case "snapshot":
        return await gateway.snapshot()
      case "query":
        return await gateway.query(args as never)
      case "act":
        return await gateway.act({ steps: args.steps as never }, { source: "bridge" })
      case "observe":
        return await gateway.observe({ clear: Boolean(args.clear) })
      case "task":
        return await gateway.task(args.op as never, args.label as string | undefined)
      case "wait":
        return await gateway.wait(args.condition as never, args.options as never)
      case "state":
        return sanitize(gateway.state())
    }
  }

  function schedule(): void {
    if (stopped || retryMs === 0 || timer !== undefined) {
      return
    }
    timer = setTimeout(() => {
      timer = undefined
      open()
    }, retryMs)
  }

  function open(): void {
    if (stopped) {
      return
    }
    let next: WebSocket
    try {
      const withToken = options.token
        ? `${options.url}${options.url.includes("?") ? "&" : "?"}token=${encodeURIComponent(options.token)}`
        : options.url
      next = new WebSocket(withToken)
    } catch {
      schedule()
      return
    }
    socket = next

    next.addEventListener("open", () => {
      announce = () => {
        if (next.readyState !== WebSocket.OPEN) {
          return
        }
        const info = whereAmI()
        if (!info) {
          return
        }
        next.send(JSON.stringify({ type: "ready", url: info.url, title: info.title }))
      }
      announce()
    })

    next.addEventListener("message", async (event) => {
      let call: BridgeCall
      try {
        call = JSON.parse(String(event.data)) as BridgeCall
      } catch {
        return
      }
      if (next.readyState !== WebSocket.OPEN) {
        return
      }

      try {
        const result = await dispatch(call)
        next.send(JSON.stringify({ id: call.id, ok: true, result }))
      } catch (error) {
        const code = isDriverError(error) ? error.code : "invalid"
        const message = error instanceof Error ? error.message : String(error)
        next.send(JSON.stringify({ id: call.id, ok: false, error: { code, message } }))
      }
    })

    next.addEventListener("close", () => {
      if (socket === next) {
        socket = undefined
        announce = () => {}
      }
      schedule()
    })

    next.addEventListener("error", () => next.close())
  }

  open()

  return {
    get connected() {
      return socket?.readyState === WebSocket.OPEN
    },
    announce() {
      announce()
    },
    dispose() {
      stopped = true
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      socket?.close()
      socket = undefined
      gateway.close?.()
    },
  }
}
