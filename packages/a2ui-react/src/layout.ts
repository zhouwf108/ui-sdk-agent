/**
 * 布局映射的框架侧收口。
 *
 * 规则本身在 `@ui-sdk-a2ui/core/layout`：它产出 kebab-case（CSS 规范写法，
 * Solid / Angular 直接吃）。React 的 `style` 只认 camelCase，这里转一次。
 */
import { camelStyle, listStyle as listStyleOf, stackStyle as stackStyleOf } from "@ui-sdk-a2ui/core"
import type { A2uiProps } from "@ui-sdk-a2ui/core"

/** Row / Column 的布局样式。 */
export function stackStyle(values: A2uiProps, direction: "row" | "column"): Record<string, string> {
  return camelStyle(stackStyleOf(values, direction))
}

/** `List` 的滚动容器。 */
export function listStyle(values: A2uiProps): Record<string, string> {
  return camelStyle(listStyleOf(values))
}
