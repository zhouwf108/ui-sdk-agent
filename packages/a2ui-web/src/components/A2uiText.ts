import { applyAttrs, applyStyle, textOf } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/** 纯文本；排版归宿主，这里只区分正文与说明文字。 */
export const A2uiText: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("span")

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    root.dataset.variant = view.values.variant === "caption" ? "caption" : "body"
    root.textContent = textOf(view.values.text)
    applyStyle(root, view.weightStyle)
  })

  return root
}
