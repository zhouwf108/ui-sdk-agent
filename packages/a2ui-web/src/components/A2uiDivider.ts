import type { UiSeparatorElement } from "@ui-sdk/web/events"
import { applyAttrs, applyStyle, uiElement } from "../dom"
import type { A2uiComponentRenderer, A2uiStyle } from "../types"

/** ui-sdk `Separator` 是 headless 的：给一条最小可见的线，视觉细节仍归宿主。 */
export const A2uiDivider: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiSeparatorElement>("ui-separator")

  ctx.watch((view) => {
    const orientation = view.values.axis === "vertical" ? "vertical" : "horizontal"
    const lineStyle: A2uiStyle =
      orientation === "vertical"
        ? { borderLeft: "1px solid currentColor", alignSelf: "stretch" }
        : { borderTop: "1px solid currentColor", width: "100%" }

    applyAttrs(root, view.attrs)
    root.orientation = orientation
    applyStyle(root, { ...view.weightStyle, ...lineStyle })
  })

  return root
}
