/**
 * 布局映射的框架侧收口。
 *
 * 规则本身在 `@ui-sdk-a2ui/core/layout`，产出 kebab-case；Solid 的 `style` 对象
 * 走 `setProperty`，kebab-case 直接用，所以这里不再转写。
 */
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
import type { JSX } from "@solidjs/web"

/** `Card` 的最小几何：协议只有 `child` + `weight`，没有内边距。 */
export function cardStyle(): JSX.CSSProperties {
  return cardStyleOf() as JSX.CSSProperties
}

/** 错误提示槽的固定高度，出现/消失不改变字段高度。 */
export function errorSlotStyle(): JSX.CSSProperties {
  return errorSlotStyleOf() as JSX.CSSProperties
}

/** invalid 时的红边与淡红环：数字框、日期 / 时间 / 密码框底座没写全。 */
export function invalidFieldStyle(invalid: true | undefined): JSX.CSSProperties | undefined {
  return invalidFieldStyleOf(invalid) as JSX.CSSProperties | undefined
}

/** `borderless` 按钮的最小几何；`default` / `primary` 交给部件，返回 `undefined`。 */
export function buttonStyle(variant: unknown): JSX.CSSProperties | undefined {
  return buttonStyleOf(variant) as JSX.CSSProperties | undefined
}

/** 次要文字（`caption`、媒体描述）。 */
export function captionStyle(): JSX.CSSProperties {
  return captionStyleOf() as JSX.CSSProperties
}

/** `Image` 的六个 `variant`；`mediumFeature` 不入侵。 */
export function imageVariantStyle(variant: unknown): JSX.CSSProperties | undefined {
  return imageVariantStyleOf(variant) as JSX.CSSProperties | undefined
}

/** `Video` 撑满容器 + 去掉基线缝。 */
export function videoStyle(): JSX.CSSProperties {
  return videoStyleOf() as JSX.CSSProperties
}

/** `displayStyle: "chips"` 的容器：换行 + 块与块之间的间距。 */
export function chipsGroupStyle(): JSX.CSSProperties {
  return chipsGroupStyleOf() as JSX.CSSProperties
}

/** 单个 chip：解除分段控件那种相邻拼接，圆角回到底座 token。 */
export function chipStyle(): JSX.CSSProperties {
  return chipStyleOf() as JSX.CSSProperties
}
