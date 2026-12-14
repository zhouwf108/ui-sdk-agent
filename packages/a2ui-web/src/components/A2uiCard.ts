import { applyAttrs, applyStyle } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/** 单子节点的分组容器。 */
export const A2uiCard: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    applyStyle(root, view.weightStyle)
    ctx.renderChild(root)
  })

  return root
}
