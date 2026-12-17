/**
 * 布局映射的框架侧收口。
 *
 * 规则本身在 `@ui-sdk-a2ui/core/layout`，产出 kebab-case；Solid 的 `style` 对象
 * 走 `setProperty`，kebab-case 直接用，所以这里不再转写。
 */
import { cardStyle as cardStyleOf, errorSlotStyle as errorSlotStyleOf } from "@ui-sdk-a2ui/core"
import type { JSX } from "@solidjs/web"

/** `Card` 的最小几何：协议只有 `child` + `weight`，没有内边距。 */
export function cardStyle(): JSX.CSSProperties {
  return cardStyleOf() as JSX.CSSProperties
}

/** 错误提示槽的固定高度，出现/消失不改变字段高度。 */
export function errorSlotStyle(): JSX.CSSProperties {
  return errorSlotStyleOf() as JSX.CSSProperties
}
