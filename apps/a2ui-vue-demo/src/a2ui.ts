import { reactive } from "vue"
import { createA2ui, toWireMessage } from "@ui-sdk-a2ui/vue"
import type { A2uiAction, A2uiAgentFunctionCall, A2uiIssue, A2uiOutboundMessage } from "@ui-sdk-a2ui/vue"
import { bizCatalog, bizComponents } from "./demo/biz/catalog"
import { demoCatalog } from "./demo/catalog"
import { allSurfaces, createSurfaceMessages } from "./demo/surfaces"

/** 最近 20 条 action，右侧面板直接展示。 */
export const actionLog = reactive<A2uiAction[]>([])
/** 协议校验 / 处理 / 渲染错误。正常演示时应当一直是空的。 */
export const errorLog = reactive<A2uiIssue[]>([])
/** 渲染器发给 agent 的 wire 信封（原样 JSON），用于核对双向 RPC。 */
export const outboundLog = reactive<Record<string, unknown>[]>([])

export const a2ui = createA2ui({
  catalogs: [demoCatalog],
  /**
   * 自建业务组件与 basic catalog 的 18 个组件共存于同一张注册表：
   * 组件名 → 框架组件。自定义 catalog 只决定「哪块 surface 允许用哪些名字」。
   */
  components: bizComponents,
  onAction(action) {
    actionLog.unshift(action)
    if (actionLog.length > 20) actionLog.pop()
  },
  onError(issue) {
    errorLog.unshift(issue)
    if (errorLog.length > 20) errorLog.pop()
  },
  onOutbound(message) {
    logOutbound(message)
    if (message.type === "callAgentFunction") answerLikeAnAgent(message)
  },
})

/**
 * 自定义 catalog 必须在任何用到它的 `createSurface` 之前进 store。
 *
 * 这和 `createA2ui({ catalogs: [...] })` 等价，单独写出来是为了演示顺序：
 * `addCatalog` 之后 `getRendererCapabilities()` 的 `supportedCatalogIds` 就会多出它，
 * agent 据此才知道「这张 surface 可以要哪些组件」。
 */
a2ui.store.addCatalog(bizCatalog.toCatalog())

/**
 * 交给 agent 的能力声明。
 *
 * `includeInlineCatalogs` 会把自定义 catalog 的完整文档一并塞进去 ——
 * 远端 agent 没有本地文件，只靠这一份就能知道组件名、属性与说明。
 */
export function rendererCapabilities(): Record<string, unknown> {
  return a2ui.store.getRendererCapabilities({ includeInlineCatalogs: true }) as unknown as Record<string, unknown>
}

/** 记 wire 形态，而不是内部归一后的对象：演示的是"发出去什么"。 */
function logOutbound(message: A2uiOutboundMessage): void {
  outboundLog.unshift(toWireMessage(message))
  if (outboundLog.length > 20) outboundLog.pop()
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
 * 投递 demo 的全部 surface（四块 basic + 两块走自定义 catalog 的）。
 *
 * 真实场景里这些 JSON 来自 agent（SSE / WebSocket / HTTP），这里写死是为了
 * 让 demo 每次打开都在同一个状态，方便对照 catalog 逐项点一遍。
 */
export function seedDemo(): void {
  for (const surface of allSurfaces) {
    if (a2ui.store.hasSurface(surface.id)) continue
    a2ui.process(createSurfaceMessages(surface))
  }
}
