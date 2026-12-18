/**
 * 表单值转换与受控回写。
 *
 * 规则来自 A2UI 协议（`Dynamic*` 求值后的形态、`@checks` 的 `invalid`），
 * 与渲染框架无关，所以只留这一份。六个适配器全部从这里取。
 */
import type { A2uiPropValue } from "./types"

/** 部件回调里 `details` 的最小形状：只要 `cancel()`。DOM 事件里它就是 `preventDefault()`。 */
export interface CancelableDetails {
  cancel?: () => void
}

/** 适配器暴露给组件的写回函数：`set(属性名, 值)`，返回 `false` 表示该属性没有绑定。 */
export type Setter = (key: string, value: A2uiPropValue) => boolean

/**
 * 受控回写：值变化 → 写回 dataModel。
 *
 * `set()` 返回 `false` 说明这个属性是字面量（没有绑定），
 * 此时调用 `details.cancel()` 让部件保持原值 ——
 * 比“看起来可写、实际被静默丢弃”更早暴露问题。
 */
export function writeBack(
  set: Setter,
  key: string,
  map?: (value: unknown) => A2uiPropValue,
): (next: unknown, details?: CancelableDetails) => void {
  return (next, details) => {
    if (!set(key, map ? map(next) : (next as A2uiPropValue))) details?.cancel?.()
  }
}

/** 字符串属性；`null` / 数字 / 布尔统一转成字符串，其余给空串。 */
export function asText(value: unknown): string {
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return ""
}

/** 布尔属性；只认真正的 `true`，绑定求值出的 `"true"` 也算。 */
export function asBoolean(value: unknown): boolean {
  if (value === true) return true
  return value === "true"
}

/** 字符串数组属性（`ChoicePicker.value` 这类 `DynamicStringList`）。 */
export function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === "string")
}

/** 数值属性；缺省或非数字给 `fallback`。 */
export function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

/** `@checks` 的 `invalid` 入参：没有校验失败时保持 `undefined`，把原生校验还给浏览器。 */
export function invalidOf(valid: boolean): true | undefined {
  return valid ? undefined : true
}

/**
 * 字段当前有没有内容。
 *
 * 只用于决定「校验提示要不要显示」：agent 预填了一个值却不合法时应当立刻提示，
 * 空字段则等用户先碰一下。空串、空数组、`false`、`null` / `undefined` 都算没有内容。
 */
export function hasFieldContent(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== ""
  if (typeof value === "number") return Number.isFinite(value)
  if (typeof value === "boolean") return value
  if (Array.isArray(value)) return value.length > 0
  return value != null
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/
const ISO_TIME = /^\d{2}:\d{2}(?::\d{2})?$/

/**
 * `DateTimeInput.min` / `max` 只在形态匹配时才透传。
 *
 * 部件对非法 ISO 字符串的处理是“整段不可用”，agent 写错一个字就会把控件锁死；
 * 这里宁可丢掉约束，也不要让界面失去可操作性。
 */
export function isoBound(value: unknown, mode: "date" | "time"): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return (mode === "time" ? ISO_TIME : ISO_DATE).test(trimmed) ? trimmed : undefined
}
