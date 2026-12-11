import type { A2uiAction } from "./types"

/**
 * 渲染器 → agent 的四类出站消息。
 *
 * A2UI 1.0 的渲染器只往 agent 发四种信封，这里把它们归一成带 `type` 判别字段的
 * 普通对象：宿主不必认识 `callAgentFunction` / `rendererFunctionResponse` 这些驼峰信封名，
 * 也不会被 `version` 字段分散注意力。需要协议原文时用 `toWireMessage()` 转回去。
 */
export type A2uiOutboundMessage =
  | A2uiAgentFunctionCall
  | A2uiRendererFunctionResponse
  | A2uiOutboundAction
  | A2uiOutboundError

/** agent 端函数的调用请求：参数已被求值，可直接 JSON 序列化。 */
export interface A2uiFunctionCall {
  /** 函数名，即协议里的 `callFunction["@call"]`。 */
  name: string
  /** 函数所在 catalog；缺省时由 surface 的默认 catalog 解析。 */
  catalogId?: string
  /** 已求值（`@path` / `@call` 都展开过）的参数。 */
  args: Record<string, unknown>
}

/**
 * 本地没有实现的函数被路由到 agent。
 *
 * 宿主把它发给 agent，agent 执行后用 `agentFunctionResponse`（同一 `functionCallId`）
 * 投喂回 `store.process()`，挂起的 action 就会拿到返回值。
 */
export interface A2uiAgentFunctionCall {
  type: "callAgentFunction"
  surfaceId: string
  functionCallId: string
  call: A2uiFunctionCall
}

/** agent 要求渲染器执行本地函数后的回执。 */
export interface A2uiRendererFunctionResponse {
  type: "rendererFunctionResponse"
  functionCallId: string
  value?: unknown
  error?: { code: string; message: string }
}

/** 要发给 agent 的 action（已经展开好 `context` / `userMessage`）。 */
export interface A2uiOutboundAction {
  type: "action"
  action: A2uiAction
}

/** 渲染器要报告给 agent 的协议错误（校验失败、未知组件等）。 */
export interface A2uiOutboundError {
  type: "error"
  code: string
  message: string
  surfaceId?: string
  functionCallId?: string
  /** 校验失败时指向数据模型或组件路径。 */
  path?: string
}

/**
 * 把出站消息还原成 A2UI 1.0 的 wire 信封。
 *
 * 本包只支持 1.0，所以 `version` 固定。宿主的传输层（SSE / WebSocket / postMessage）
 * 只需要 `JSON.stringify(toWireMessage(message))`，不用自己拼协议字段。
 */
export function toWireMessage(message: A2uiOutboundMessage): Record<string, unknown> {
  switch (message.type) {
    case "action":
      return { version: "1.0", action: { ...message.action } }

    case "callAgentFunction":
      return {
        version: "1.0",
        callAgentFunction: {
          surfaceId: message.surfaceId,
          functionCallId: message.functionCallId,
          callFunction: {
            "@call": message.call.name,
            ...(message.call.catalogId === undefined ? {} : { catalogId: message.call.catalogId }),
            args: message.call.args,
          },
        },
      }

    case "rendererFunctionResponse":
      return {
        version: "1.0",
        rendererFunctionResponse: {
          functionCallId: message.functionCallId,
          ...(message.error ? { error: message.error } : {}),
          ...(message.error || message.value === undefined ? {} : { value: message.value }),
        },
      }

    case "error":
      return {
        version: "1.0",
        error: {
          code: message.code,
          message: message.message,
          ...(message.surfaceId === undefined ? {} : { surfaceId: message.surfaceId }),
          ...(message.functionCallId === undefined ? {} : { functionCallId: message.functionCallId }),
          ...(message.path === undefined ? {} : { path: message.path }),
        },
      }
  }
}
