import type { A2uiPropValue } from "@ui-sdk-a2ui/core"

/**
 * 表单值转换与写回。
 *
 * 与 `@ui-sdk-a2ui/react` / `@ui-sdk-a2ui/vue` 是同一套规则（语义来自协议，不是框架）。
 * 先各自保留一份，等下一个功能版本统一提到 `@ui-sdk-a2ui/core`，
 * 这样 core 与本包不必为了“删重复”单独发一次版本。
 */

/** 部件回调里 `details` 的最小形状：只要 `cancel()`。DOM 事件里它就是 `preventDefault()`。 */
export interface CancelableDetails {
  cancel?: () => void
}

/** 组件上下文暴露的写回函数：`set(属性名, 值)`。 */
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
    if (!set(key, map ? map(next) : next)) details?.cancel?.()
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

/** 事件细节里拿 `value`：上游的变更事件统一是 `detail.value`。 */
export function eventValue(event: Event): unknown {
  return (event as CustomEvent<{ value?: unknown }>).detail?.value
}

/** 把 DOM 的 `CustomEvent` 变成 `writeBack()` 认的 `details`。 */
export function cancelable(event: Event): CancelableDetails {
  return { cancel: () => event.preventDefault() }
}
