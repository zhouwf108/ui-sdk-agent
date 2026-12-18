import type { A2uiAccessibility, A2uiProps, A2uiValidationResult, A2uiValidationSeverity } from "./types"
import { hasFieldContent } from "./inputs"

export interface ValidationView {
  valid: boolean
  errors: string[]
  results: A2uiValidationResult[]
}

/** 校验提示的展示视图：没到该提示的时候是 `undefined`，既不写内联样式也不出文案。 */
export interface ValidationReveal {
  invalid: true | undefined
  message: string | undefined
}

const HIDDEN_REVEAL: ValidationReveal = { invalid: undefined, message: undefined }

const EMPTY_VALIDATION: ValidationView = { valid: true, errors: [], results: [] }
const SEVERITIES: readonly A2uiValidationSeverity[] = ["error", "warning", "info"]

function toResult(value: unknown): A2uiValidationResult | undefined {
  if (!value || typeof value !== "object") return undefined
  const record = value as Record<string, unknown>
  if (typeof record.valid !== "boolean") return undefined
  const severity = SEVERITIES.includes(record.severity as A2uiValidationSeverity)
    ? (record.severity as A2uiValidationSeverity)
    : "error"
  return {
    valid: record.valid,
    message: typeof record.message === "string" ? record.message : "",
    code: typeof record.code === "string" ? record.code : undefined,
    severity,
  }
}

/**
 * 读取 `@checks` 的结果。
 *
 * 求值不在本包：web_core 的 binder 会执行 `@checks`（含 `regex` 方言与异步函数调用），
 * 并把 `isValid` / `validationErrors` / `validationResults` 注入到组件属性上。
 * 这里只做归一，避免把 `@checks` 误翻译成浏览器原生的 `required` / `pattern`。
 */
export function validationOf(values: A2uiProps): ValidationView {
  const rawResults = values.validationResults
  const results = Array.isArray(rawResults)
    ? rawResults.map(toResult).filter((item): item is A2uiValidationResult => item !== undefined)
    : []

  const rawErrors = values.validationErrors
  const errors = Array.isArray(rawErrors)
    ? rawErrors.filter((item): item is string => typeof item === "string" && item.length > 0)
    : results.filter((item) => !item.valid && item.message).map((item) => item.message)

  if (results.length === 0 && errors.length === 0 && typeof values.isValid !== "boolean") {
    return EMPTY_VALIDATION
  }

  const valid = typeof values.isValid === "boolean" ? values.isValid : errors.length === 0
  return { valid, errors, results }
}

/**
 * 字段此刻该不该显示校验失败。
 *
 * 协议里只有 `@checks` 的求值结果，没有「用户碰过没有」：刚生成的表单里 required 字段
 * 全是空串，求值当场失败；把结果原样透给部件，就是一张一出来全红、全带「请填写」的空表单。
 * 这里按两件事决定：
 *
 * - `touched`：用户在这个字段上写过值（各适配器在 `set()` 里置位）；
 * - 字段本身有内容（`hasFieldContent`）：agent 预填的值不合法时应当立刻提示。
 *
 * 两者都不满足就先不提示，`valid` / `errors` 仍是原始求值结果。提交级校验不在这里 ——
 * 那是 agent 拿到 action 之后自己的事。
 */
export function revealOf(validation: ValidationView, touched: boolean, value: unknown): ValidationReveal {
  if (validation.valid) return HIDDEN_REVEAL
  if (!touched && !hasFieldContent(value)) return HIDDEN_REVEAL
  return { invalid: true, message: validation.errors[0] }
}

/**
 * 读取 `@accessibility`。
 *
 * 1.0 的键带 `@` 前缀，web_core 会同时镜像出一份 `accessibility`；两者取其一即可。
 */
export function accessibilityOf(values: A2uiProps): A2uiAccessibility {
  const raw = values.accessibility ?? values["@accessibility"]
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const record = raw as Record<string, unknown>
  const live = record.live
  return {
    label: typeof record.label === "string" && record.label ? record.label : undefined,
    description: typeof record.description === "string" && record.description ? record.description : undefined,
    live: live === "polite" || live === "assertive" || live === "off" ? live : undefined,
    hidden: record.hidden === true ? true : undefined,
  }
}

/** `@accessibility` → 可直接透传到部件的 ARIA 属性。 */
export function ariaAttributesOf(values: A2uiProps): Record<string, string> {
  const a11y = accessibilityOf(values)
  const attrs: Record<string, string> = {}
  if (a11y.label) attrs["aria-label"] = a11y.label
  if (a11y.description) attrs["aria-description"] = a11y.description
  if (a11y.live && a11y.live !== "off") attrs["aria-live"] = a11y.live
  if (a11y.hidden) attrs["aria-hidden"] = "true"
  return attrs
}
