import { cardStyle } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/** 单子节点的分组容器。 */
export const A2uiCard: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    // 协议里 `Card` 只有 child + weight，内边距与描边由渲染层兜底。
    applyStyle(root, { ...cardStyle(), ...view.weightStyle })
    ctx.renderChild(root)
  })

  return root
}
