import { createA2ui, toWireMessage } from "@ui-sdk-a2ui/react"
import type {
  A2uiAction,
  A2uiAgentFunctionCall,
  A2uiIssue,
  A2uiOutboundMessage,
} from "@ui-sdk-a2ui/react"
import { demoCatalog } from "./demo/catalog"
import { createSurfaceMessages, demoSurfaces } from "./demo/surfaces"

/**
 * 日志面板的状态。
 *
 * 渲染器本身不依赖 React；这些数组是「宿主自己的状态」，用一份最小的外部 store
 * 暴露给 `useSyncExternalStore` —— 不引入状态库，也避免把渲染器包成 React 组件。
 */
export interface DemoLogs {
  actionLog: A2uiAction[]
  errorLog: A2uiIssue[]
  outboundLog: Record<string, unknown>[]
}

const MAX_LOG = 20
let logs: DemoLogs = { actionLog: [], errorLog: [], outboundLog: [] }
const listeners = new Set<() => void>()

/** `getSnapshot` 必须返回稳定引用，只有真的变了才换对象。 */
export function getLogs(): DemoLogs {
  return logs
}

export function subscribeLogs(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(patch: Partial<DemoLogs>): void {
  logs = { ...logs, ...patch }
  for (const listener of listeners) listener()
}

export function clearLog(kind: keyof DemoLogs): void {
  publish({ [kind]: [] } as Partial<DemoLogs>)
}

export const a2ui = createA2ui({
  catalogs: [demoCatalog],
  onAction(action) {
    publish({ actionLog: [action, ...logs.actionLog].slice(0, MAX_LOG) })
  },
  onError(issue) {
    publish({ errorLog: [issue, ...logs.errorLog].slice(0, MAX_LOG) })
  },
  onOutbound(message) {
    logOutbound(message)
    if (message.type === "callAgentFunction") answerLikeAnAgent(message)
  },
})

/** 记 wire 形态，而不是内部归一后的对象：演示的是"发出去什么"。 */
function logOutbound(message: A2uiOutboundMessage): void {
  publish({ outboundLog: [toWireMessage(message), ...logs.outboundLog].slice(0, MAX_LOG) })
}

/**
 * 一个只认 `lookupCustomer` 的假 agent。
 *
 * 真实现里这里是 SSE / WebSocket 的另一端：回 `agentFunctionResponse` 结掉挂起的调用，
 * 再用 `updateDataModel` 把结果写进界面 —— 渲染器不替 agent 决定 UI 长什么样。
 */
function answerLikeAnAgent(message: A2uiAgentFunctionCall): void {
  const { surfaceId, functionCallId, call } = message
  setTimeout(() => {
    a2ui.process({
      version: "1.0",
      agentFunctionResponse: {
        functionCallId,
        value: { name: "林小满", tier: "金卡", id: call.args.id },
      },
    })
    a2ui.process([
      { version: "1.0", updateDataModel: { surfaceId, path: "/customerName", value: "林小满" } },
      { version: "1.0", updateDataModel: { surfaceId, path: "/customerTier", value: "金卡 · 已实名" } },
    ])
  }, 400)
}

/**
 * 投递 demo 的四块 surface。
 *
 * 真实场景里这些 JSON 来自 agent（SSE / WebSocket / HTTP），这里写死是为了
 * 让 demo 每次打开都在同一个状态，方便对照 catalog 逐项点一遍。
 */
export function seedDemo(): void {
  for (const surface of demoSurfaces) {
    if (a2ui.store.hasSurface(surface.id)) continue
    a2ui.process(createSurfaceMessages(surface))
  }
}
