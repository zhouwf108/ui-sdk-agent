/**
 * 布局映射的框架侧收口。
 *
 * 规则本身在 `@ui-sdk-a2ui/core/layout`：它产出 kebab-case（CSS 规范写法）。
 * Svelte 的 `style={...}` 用 `styleOf()` 转字符串，camelCase 与 kebab-case 都能吃，
 * 这里保持 camelCase 与 `weightStyle` 一致。
 */
import { camelStyle, listStyle as listStyleOf, stackStyle as stackStyleOf } from "@ui-sdk-a2ui/core"
import { cardStyle as cardStyleOf, errorSlotStyle as errorSlotStyleOf } from "@ui-sdk-a2ui/core"
import {
  buttonStyle as buttonStyleOf,
  captionStyle as captionStyleOf,
  chipStyle as chipStyleOf,
  chipsGroupStyle as chipsGroupStyleOf,
  imageVariantStyle as imageVariantStyleOf,
  invalidFieldStyle as invalidFieldStyleOf,
  videoStyle as videoStyleOf,
} from "@ui-sdk-a2ui/core"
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

/** invalid 时的红边与淡红环：数字框、日期 / 时间 / 密码框底座没写全。 */
export function invalidFieldStyle(invalid: true | undefined): Record<string, string> | undefined {
  const style = invalidFieldStyleOf(invalid)
  return style ? camelStyle(style) : undefined
}

/** `borderless` 按钮的最小几何；`default` / `primary` 交给部件，返回 `undefined`。 */
export function buttonStyle(variant: unknown): Record<string, string> | undefined {
  const style = buttonStyleOf(variant)
  return style ? camelStyle(style) : undefined
}

/** 次要文字（`caption`、媒体描述）。 */
export function captionStyle(): Record<string, string> {
  return camelStyle(captionStyleOf())
}

/** `Image` 的六个 `variant`；`mediumFeature` 不入侵。 */
export function imageVariantStyle(variant: unknown): Record<string, string> | undefined {
  const style = imageVariantStyleOf(variant)
  return style ? camelStyle(style) : undefined
}

/** `Video` 撑满容器 + 去掉基线缝。 */
export function videoStyle(): Record<string, string> {
  return camelStyle(videoStyleOf())
}

/** `displayStyle: "chips"` 的容器：换行 + 块与块之间的间距。 */
export function chipsGroupStyle(): Record<string, string> {
  return camelStyle(chipsGroupStyleOf())
}

/** 单个 chip：解除分段控件那种相邻拼接，圆角回到底座 token。 */
export function chipStyle(): Record<string, string> {
  return camelStyle(chipStyleOf())
}
