/**
 * 布局映射的框架侧收口。
 *
 * 规则本身在 `@ui-sdk-a2ui/core/layout`：它产出 kebab-case（CSS 规范写法）。
 * Svelte 的 `style={...}` 用 `styleOf()` 转字符串，camelCase 与 kebab-case 都能吃，
 * 这里保持 camelCase 与 `weightStyle` 一致。
 */
import { camelStyle, listStyle as listStyleOf, stackStyle as stackStyleOf } from "@ui-sdk-a2ui/core"
import { cardStyle as cardStyleOf, errorSlotStyle as errorSlotStyleOf } from "@ui-sdk-a2ui/core"
import type { A2uiProps } from "@ui-sdk-a2ui/core"

/** Row / Column 的布局样式。 */
export function stackStyle(values: A2uiProps, direction: "row" | "column"): Record<string, string> {
  return camelStyle(stackStyleOf(values, direction))
}

/** `List` 的滚动容器。 */
export function listStyle(values: A2uiProps): Record<string, string> {
  return camelStyle(listStyleOf(values))
}

/** `Card` 的最小几何：协议只有 `child` + `weight`，没有内边距。 */
export function cardStyle(): Record<string, string> {
  return camelStyle(cardStyleOf())
}

/** 错误提示槽的固定高度，出现/消失不改变字段高度。 */
export function errorSlotStyle(): Record<string, string> {
  return camelStyle(errorSlotStyleOf())
}
