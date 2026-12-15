import { applyAttrs, applyStyle } from "../dom"
import { stackStyle } from "@ui-sdk-a2ui/core"
import type { A2uiComponentRenderer } from "../types"

/** 横向 flex 布局；间距与视觉由宿主决定。 */
export const A2uiRow: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    applyStyle(root, { ...view.weightStyle, ...stackStyle(view.values, "row") })
    ctx.renderChildren(root)
  })

  return root
}
