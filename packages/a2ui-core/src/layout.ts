/**
 * 布局映射：A2UI 的 `justify` / `align` / `direction` / `weight` → CSS。
 *
 * 键名统一用 kebab-case —— 这是 CSSOM 的规范写法，也是 Solid 2（`style.setProperty`）
 * 与 Angular（`[style]` 里混写）唯一能直接吃的形态。用 camelCase 的框架
 * （Vue / React / Svelte）在各自适配层调 `camelStyle()` 转一次。
 *
 * 用内联样式而不是 Tailwind class：渲染器不发 CSS，宿主没装 Tailwind 时
 * class 只会静默失效；flex 这几条又不涉及设计 token，内联最稳。
 */
import { stackGap } from "./defaults"
import type { A2uiProps } from "./types"

/** A2UI 的 `justify` → CSS `justify-content`。`stretch` 对主轴无意义，忽略。 */
const JUSTIFY: Record<string, string> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  spaceBetween: "space-between",
  spaceAround: "space-around",
  spaceEvenly: "space-evenly",
}

/** A2UI 的 `align` → CSS `align-items`。 */
const ALIGN: Record<string, string> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
}

export function justifyContent(value: unknown): string | undefined {
  return typeof value === "string" ? JUSTIFY[value] : undefined
}

export function alignItems(value: unknown): string | undefined {
  return typeof value === "string" ? ALIGN[value] : undefined
}

export function flexDirection(value: unknown, fallback: "row" | "column"): "row" | "column" {
  if (value === "horizontal") return "row"
  if (value === "vertical") return "column"
  return fallback
}

/** `weight` 是有限数字才算比例（`@path` 绑定解包后可能为空）。 */
function hasWeightValue(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value)
}

/** Row / Column 的布局样式。 */
export function stackStyle(values: A2uiProps, direction: "row" | "column"): Record<string, string> {
  const style: Record<string, string> = {
    display: "flex",
    "flex-direction": direction,
    // 协议没有 gap 这类属性，不给就只能一个挨一个；
    // `--a2ui-row-gap` / `--a2ui-column-gap` 分档，`--a2ui-gap` 统一改，设 0 即全关。
    gap: stackGap(direction),
  }
  // `Column` 是纵向的"整行容器"，铺满父容器宽度，否则放进 `Row` 里的一列只有内容宽，
  // 多列表单会塌成一条；`Row` 不给 —— 它按内容排布。
  // 带 `weight` 时**不能**给：`width: 100%` 让每一项的 flex-basis 都是满宽，剩余空间为负，
  // 走的是按 basis 等比收缩而不是 `flex-grow`，2:1 会渲染成 1:1。
  if (direction === "column" && !hasWeightValue(values.weight)) {
    style.width = "var(--a2ui-column-width, 100%)"
  }
  const justify = justifyContent(values.justify)
  const align = alignItems(values.align)
  if (justify) style["justify-content"] = justify
  if (align) style["align-items"] = align
  return style
}

/** `List` 的滚动容器：只让主轴方向滚动，尺寸由宿主决定。 */
export function listStyle(values: A2uiProps): Record<string, string> {
  const direction = flexDirection(values.direction, "column")
  const style = stackStyle(values, direction)
  // 列表有自己的节奏：`--a2ui-list-gap` 单独一档，不跟着 Row / Column 走。
  style.gap = stackGap("list")
  // 列表的宽度由内容与父容器决定（官方也不给），不要继承 Column 的 100%。
  delete style.width
  style["overflow-x"] = direction === "row" ? "auto" : "hidden"
  style["overflow-y"] = direction === "column" ? "auto" : "hidden"
  return style
}

/**
 * A2UI `weight` → `flex-grow`。
 *
 * 每个最外层节点的布局都由它自己负责，所以 weight 必须落在**根元素**上；
 * 并进同一个样式对象，避免 `[style]` 与 `[style.flex-grow]` 互相覆盖。
 */
export function withWeight(
  style: Record<string, string>,
  weight: number | null | undefined,
): Record<string, string> {
  if (!hasWeightValue(weight)) return style
  return { ...style, "flex-grow": String(weight) }
}

/** 只有 weight 时用的样式对象（Text / Button / Card 这类不自己定布局的组件）。 */
export function weightStyle(weight: number | null | undefined): Record<string, string> {
  return withWeight({}, weight)
}

/** kebab-case 样式对象 → camelCase，给 React / Vue / Svelte 的 `style` 用。 */
export function camelStyle(style: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(style)) {
    out[key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value
  }
  return out
}
