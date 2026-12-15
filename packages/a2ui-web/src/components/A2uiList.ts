import { applyAttrs, applyStyle } from "../dom"
import { listStyle } from "@ui-sdk-a2ui/core"
import type { A2uiComponentRenderer } from "../types"

/** 可滚动列表：只让主轴方向滚动，尺寸由宿主决定。 */
export const A2uiList: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    applyStyle(root, { ...view.weightStyle, ...listStyle(view.values), minWidth: 0 })
    ctx.renderChildren(root)
  })

  return root
}
