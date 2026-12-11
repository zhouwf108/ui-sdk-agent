import type { A2uiErrorPayload } from "./adapter"

export type A2uiIssueCode =
  | "PROCESSING_ERROR"
  | "RENDER_ERROR"
  | "UNKNOWN_COMPONENT"
  | "NO_CONTEXT"
  | "NO_OUTBOUND"
  | "DISPOSED"

/** 统一后的失败信息：A2UI 自己的错误码 + 本包的渲染错误码。 */
export interface A2uiIssue {
  code: string
  message: string
  surfaceId?: string
  componentId?: string
  details?: Record<string, unknown>
  cause?: unknown
}

/** 本包的渲染层错误。协议错误仍由 web_core 抛，经 `toA2uiIssue` 归一。 */
export class A2uiRenderError extends Error {
  readonly code: A2uiIssueCode
  readonly surfaceId?: string
  readonly componentId?: string

  constructor(
    code: A2uiIssueCode,
    message: string,
    options: { surfaceId?: string; componentId?: string; cause?: unknown } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = "A2uiRenderError"
    this.code = code
    this.surfaceId = options.surfaceId
    this.componentId = options.componentId
  }
}

/** 归一任意错误；A2UI 的 `A2uiError` 自带 `code`，直接沿用。 */
export function toA2uiIssue(error: unknown, context: Omit<A2uiIssue, "code" | "message"> = {}): A2uiIssue {
  if (error instanceof A2uiRenderError) {
    return {
      ...context,
      code: error.code,
      message: error.message,
      surfaceId: error.surfaceId ?? context.surfaceId,
      componentId: error.componentId ?? context.componentId,
      cause: error,
    }
  }

  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>
    const code = typeof record.code === "string" ? record.code : "PROCESSING_ERROR"
    const message = typeof record.message === "string" ? record.message : String(error)
    return {
      ...context,
      code,
      message,
      surfaceId: typeof record.surfaceId === "string" ? record.surfaceId : context.surfaceId,
      cause: error,
    }
  }

  return { ...context, code: "PROCESSING_ERROR", message: String(error), cause: error }
}

/** 把 web_core 出站错误信封归一成 `A2uiIssue`。 */
export function fromErrorPayload(payload: A2uiErrorPayload): A2uiIssue {
  return {
    code: payload.code,
    message: payload.message,
    surfaceId: payload.surfaceId,
    details: payload.details,
  }
}
