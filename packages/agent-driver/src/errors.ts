import type { AgentStep, DriverErrorCode } from "./types"

export interface DriverErrorOptions {
  /** 失败发生在哪一步。 */
  step?: AgentStep
  /** 结构化附加信息；不要塞页面正文。 */
  detail?: Record<string, unknown>
  cause?: unknown
}

/**
 * 所有能被调用方处理的失败都用它抛。
 *
 * 为什么不是普通 `Error` + 字符串前缀：agent 需要据此决策（超时该重试、被拒绝该问人、
 * 页面不在该换目标），而字符串匹配既不稳定也说不清。`code` 同时会原样过桥、过 MCP。
 */
export class DriverError extends Error {
  readonly code: DriverErrorCode
  readonly step?: AgentStep
  readonly detail?: Record<string, unknown>

  constructor(code: DriverErrorCode, message: string, options: DriverErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = "DriverError"
    this.code = code
    if (options.step !== undefined) {
      this.step = options.step
    }
    if (options.detail !== undefined) {
      this.detail = options.detail
    }
  }
}

/**
 * 跨进程还原后的错误不再是同一个类实例，所以除了 `instanceof` 还认形状。
 * 桥与 MCP 都靠它判断「这是不是可结构化转发的失败」。
 */
export function isDriverError(value: unknown): value is DriverError {
  if (value instanceof DriverError) {
    return true
  }
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { name?: unknown }).name === "DriverError" &&
    typeof (value as { code?: unknown }).code === "string"
  )
}
