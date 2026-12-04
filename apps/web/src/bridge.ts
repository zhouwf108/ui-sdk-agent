import { agent } from "./agent"
import { agentTaskActive, agentTaskEnd, agentTaskStart, agentTaskStatus } from "./lib/agent-frame"

/** 上一次 act 结束的时间：用来判断「连续多次调用却没包任务」，好给一句提示。 */
let lastActAt = 0

/**
 * 页面侧的 WebSocket 客户端：把 window.agent 桥接到本机的 ui-sdk 桥服务。
 *
 * 不在 dev 上做限制——桥属于「部署方决定要不要开」的能力，而不是构建期的开关。
 * 默认连 ws://127.0.0.1:5174/__agent；用 VITE_AGENT_BRIDGE_URL 改地址，
 * 值设成 "off" 就整段关掉（离线部署或不想暴露时用）。
 *
 * 安全性由服务端负责：只绑回环地址、校验 Origin、可选 token。页面这侧只负责连。
 */

type Protocol = {
  id: number
  method: string
  args?: Record<string, unknown>
}

type ActInput = Parameters<typeof agent.act>[0]
type QueryInput = Parameters<typeof agent.query>[0]

type PageScope = typeof window & {
  __uiSdkChangeLog?: unknown[]
  __uiSdkStop?: () => void
}

/** 连上就装收集器，之后人做的改动都能被 observe 读到。 */
function installCollector() {
  const scope = window as PageScope
  if (scope.__uiSdkChangeLog) {
    return
  }
  scope.__uiSdkChangeLog = []
  scope.__uiSdkStop = agent.subscribe((change) => {
    scope.__uiSdkChangeLog?.push(change)
  })
}

async function dispatch(request: Protocol): Promise<unknown> {
  switch (request.method) {
    case "snapshot":
      return agent.snapshot()

    case "query":
      return await agent.query((request.args ?? {}) as QueryInput)

    case "act": {
      const startedAt = Date.now()
      const result = await agent.act(request.args as ActInput)
      const task = agentTaskStatus()
      // 连续两次 act 之间没有任务：把“灯灭过”这件 agent 看不见的事说给它听。
      // 只是提示，不替它做决定。
      const hint =
        !task.open && lastActAt > 0 && startedAt - lastActAt < 30_000
          ? '这次调用没有包任务，页面上的「agent 正在操作」提示已在两次调用之间熄灭。如果还在同一次请求里，先 page_task {op:"begin", label:"…"} 再继续。'
          : undefined
      lastActAt = Date.now()
      return hint ? { ...result, task, hint } : { ...result, task }
    }

    /**
     * 任务作用域：一次用户请求里可能有好几次 act（换页、开弹窗、填表、提交）。
     * 调用方在任务开始时 begin、结束时 end，页面上的「agent 在操作」就不会
     * 在两次 act 之间熄灭。忘了 end 也不怕：120s 没动静自动结束。
     */
    case "task": {
      const op = request.args?.op
      if (op === "begin") {
        const label = typeof request.args?.label === "string" ? request.args.label : ""
        agentTaskStart(label)
        return { ok: true, ...agentTaskStatus() }
      }
      if (op === "end") {
        if (!agentTaskActive()) {
          throw new Error(
            '任务没开，不需要 end。要包任务先在动手之前 begin（带 label 会显示在页面角标上）。',
          )
        }
        agentTaskEnd()
        return { ok: true, ...agentTaskStatus() }
      }
      if (op === "status") {
        return { ok: true, ...agentTaskStatus() }
      }
      throw new Error('task 的 args.op 只能是 "begin"、"end" 或 "status"。')
    }

    case "observe": {
      installCollector()
      const scope = window as PageScope
      const log = [...(scope.__uiSdkChangeLog ?? [])]
      if (request.args?.clear) {
        scope.__uiSdkChangeLog = []
      }
      return log
    }

    default:
      throw new Error(`未知方法 ${request.method}。支持 snapshot、query、act、observe。`)
  }
}

export type AgentBridgeOptions = {
  /** 断开后重连的间隔，毫秒。设为 0 表示不重连。 */
  retry?: number
}

/**
 * 上报当前页面的 url / title。连上时自动做一次；SPA 内换路由不会重连 WebSocket，
 * 所以换页后要再报一次，否则桥里记的还是进入站点时那一页，按地址挑页面会挑错。
 */
let announce = () => {}

export function announcePage() {
  announce()
}

/** 连接桥服务，返回一个断开连接的函数。 */
export function connectAgentBridge(
  url: string,
  { retry = 3000 }: AgentBridgeOptions = {},
): () => void {
  let socket: WebSocket | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  const schedule = () => {
    if (stopped || retry === 0 || timer) {
      return
    }
    timer = setTimeout(() => {
      timer = undefined
      open()
    }, retry)
  }

  const open = () => {
    if (stopped) {
      return
    }
    let next: WebSocket
    try {
      next = new WebSocket(url)
    } catch {
      schedule()
      return
    }
    socket = next

    next.addEventListener("open", () => {
      installCollector()
      announce = () => {
        if (next.readyState === WebSocket.OPEN) {
          next.send(
            JSON.stringify({ type: "ready", url: location.href, title: document.title }),
          )
        }
      }
      announce()
    })

    next.addEventListener("message", async (event) => {
      let request: Protocol
      try {
        request = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (next.readyState !== WebSocket.OPEN) {
        return
      }
      try {
        next.send(JSON.stringify({ id: request.id, ok: true, result: await dispatch(request) }))
      } catch (error) {
        next.send(
          JSON.stringify({
            id: request.id,
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          }),
        )
      }
    })

    next.addEventListener("close", () => {
      if (socket === next) {
        socket = undefined
        announce = () => {}
      }
      schedule()
    })

    // 连不上时 close 也会跟着触发；这里只保证不再重复报错
    next.addEventListener("error", () => next.close())
  }

  open()

  return () => {
    stopped = true
    if (timer) {
      clearTimeout(timer)
      timer = undefined
    }
    socket?.close()
    socket = undefined
  }
}
