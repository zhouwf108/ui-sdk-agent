import { DriverError } from "./errors"
import type {
  ActInput,
  ActOptions,
  ActOutcome,
  DriverErrorCode,
  DriverState,
  ObservedChange,
  PageGateway,
  QueryInput,
  QueryResult,
  RemotePageOptions,
  SnapshotResult,
  WaitCondition,
  WaitOptions,
  WaitResult,
} from "./types"

/**
 * 跨进程的 `PageGateway`：把每次调用变成一条 `POST /agent`。
 *
 * 只有一个 HTTP 方法、一个响应形状，所以宿主可以拿任何能发请求的东西实现同一套接口
 * （Node fetch、浏览器 fetch、自建网关）。错误码原样带回来，不在这里猜。
 */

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

const EMPTY: DriverState = {
  phase: "idle",
  task: null,
  depth: 0,
  run: null,
  waiting: null,
  revision: 0,
}

type Reply = {
  ok?: boolean
  page?: string
  result?: unknown
  error?: { code?: unknown; message?: unknown }
}

const NETWORK_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EHOSTUNREACH"])

function networkError(url: string, error: unknown): DriverError {
  const code = (error as { cause?: { code?: string } } | undefined)?.cause?.code
  if (typeof code === "string" && NETWORK_CODES.has(code)) {
    return new DriverError("no-page", `连不上桥 ${url}：${code}。先启动页面桥服务。`, { cause: error })
  }
  const message = error instanceof Error ? error.message : String(error)
  return new DriverError("no-page", `调用桥 ${url} 失败：${message}`, { cause: error })
}

export function connectRemotePage(options: RemotePageOptions): PageGateway {
  const timeoutMs = options.timeoutMs ?? 320_000
  let last: DriverState = EMPTY

  async function post(method: string, args: unknown): Promise<unknown> {
    let response: Response
    try {
      response = await fetch(options.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        },
        body: JSON.stringify({
          method,
          args,
          ...(options.target ? { target: options.target } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      throw networkError(options.url, error)
    }

    const payload = (await response.json().catch(() => null)) as Reply | null

    if (!response.ok) {
      const detail =
        payload && typeof payload === "object" && "error" in payload
          ? String((payload as { error?: unknown }).error ?? "")
          : ""
      const code: DriverErrorCode =
        response.status === 401 || response.status === 403
          ? "denied"
          : response.status === 503
            ? "no-page"
            : "invalid"
      throw new DriverError(code, detail || `桥返回 HTTP ${response.status}。`)
    }

    if (!payload) {
      throw new DriverError("invalid", "桥返回的不是 JSON。")
    }
    if (!payload.ok) {
      throw new DriverError(
        asCode(payload.error?.code),
        typeof payload.error?.message === "string" ? payload.error.message : "页面返回失败",
      )
    }
    return payload.result
  }

  /** 状态是「最后一次已知值」：`state()` 同步，只能读缓存。 */
  function refresh(): void {
    void post("state", {})
      .then((value) => {
        last = value as DriverState
      })
      .catch(() => {
        /* 读状态失败不打断业务调用 */
      })
  }

  return {
    snapshot: () => post("snapshot", {}) as Promise<SnapshotResult>,

    query: (input: QueryInput) => post("query", input) as Promise<QueryResult>,

    async act(input: ActInput, actOptions?: ActOptions): Promise<ActOutcome> {
      // 过桥时 signal 不可序列化，取消由调用方的超时或桥端负责。
      const { signal, ...rest } = actOptions ?? {}
      void signal
      const outcome = (await post("act", { ...input, options: rest })) as ActOutcome
      refresh()
      return outcome
    },

    observe: (read = {}) => post("observe", { clear: read.clear === true }) as Promise<ObservedChange[]>,

    wait: (condition: WaitCondition, waitOptions?: WaitOptions) =>
      post("wait", { condition, options: { ...waitOptions, signal: undefined } }) as Promise<WaitResult>,

    async task(op, label) {
      const status = (await post("task", { op, ...(label ? { label } : {}) })) as {
        open: boolean
        label: string
        depth: number
        ageMs: number
      }
      refresh()
      return status
    },

    state: () => last,

    close() {
      /* 无长连接可断；保留接口以便宿主统一收尾。 */
    },
  }
}
