import { applyAttrs, applyStyle } from "../dom"
import { stackStyle } from "@ui-sdk-a2ui/core"
import type { A2uiComponentRenderer } from "../types"

/** 纵向 flex 布局。 */
export const A2uiColumn: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    applyStyle(root, { ...view.weightStyle, ...stackStyle(view.values, "column") })
    ctx.renderChildren(root)
  })

  return root
}
