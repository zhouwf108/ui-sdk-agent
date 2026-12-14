import type { A2uiProps } from "@ui-sdk-a2ui/core"

/**
 * 布局样式映射。
 *
 * 与 `@ui-sdk-a2ui/react` / `@ui-sdk-a2ui/vue` 的 `layout.ts` 同一套规则；
 * 等下一个功能版本再统一提到 core。
 * 用内联样式而不是 Tailwind class：本包不发 CSS，宿主没装 Tailwind 时 class 只会静默失效。
 */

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

/** Row / Column 的布局样式。 */
export function stackStyle(values: A2uiProps, direction: "row" | "column"): Record<string, string> {
  const style: Record<string, string> = {
    display: "flex",
    flexDirection: direction,
  }
  const justify = justifyContent(values.justify)
  const align = alignItems(values.align)
  if (justify) style.justifyContent = justify
  if (align) style.alignItems = align
  return style
}

/** `List` 的滚动容器：只让主轴方向滚动，尺寸由宿主决定。 */
export function listStyle(values: A2uiProps): Record<string, string> {
  const direction = flexDirection(values.direction, "column")
  const style = stackStyle(values, direction)
  style.overflowX = direction === "row" ? "auto" : "hidden"
  style.overflowY = direction === "column" ? "auto" : "hidden"
  return style
}
