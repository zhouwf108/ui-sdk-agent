/**
 * 表单值转换的入口。
 *
 * 规则本身在 `@ui-sdk-a2ui/core/inputs`（协议语义，六个适配器共用）。
 * 这里只剩「DOM 事件 → 写回参数」这一段胶水：`@ui-sdk/web` 的部件统一用
 * `CustomEvent` + `detail.value` 表达变更。
 */
import type { CancelableDetails } from "@ui-sdk-a2ui/core"

export {
  asBoolean,
  asNumber,
  asStringList,
  asText,
  invalidOf,
  isoBound,
  writeBack,
} from "@ui-sdk-a2ui/core"
export type { Setter } from "@ui-sdk-a2ui/core"

/** 事件细节里拿 `value`：上游的变更事件统一是 `detail.value`。 */
export function eventValue(event: Event): unknown {
  return (event as CustomEvent<{ value?: unknown }>).detail?.value
}

/** 把 DOM 的 `CustomEvent` 变成 `writeBack()` 认的 `details`。 */
export function cancelable(event: Event): CancelableDetails {
  return { cancel: () => event.preventDefault() }
}
