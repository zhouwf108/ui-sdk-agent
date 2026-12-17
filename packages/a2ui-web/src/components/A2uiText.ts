import { applyAttrs, applyStyle, textOf } from "../dom"
import { captionStyle } from "@ui-sdk-a2ui/core"
import type { A2uiComponentRenderer } from "../types"

/**
 * 纯文本；排版归宿主，这里只区分正文与说明文字。
 *
 * 宿主配了 `renderText` 时（典型是 Markdown），这段文本完全交给它；
 * 返回 `null` 表示这段文本不显示。
 */
export const A2uiText: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("span")
  let hostNode: Node | null = null
  let lastKey: string | null = null

  const clearHost = (): void => {
    if (hostNode) hostNode.parentNode?.removeChild(hostNode)
    hostNode = null
    lastKey = null
  }
  ctx.cleanup(clearHost)

  const renderHost = (text: string, render: (value: string) => Node | string | null): void => {
    // 文本没变就不重建：每次属性变化都重建会把宿主节点里的状态（展开、滚动）丢掉。
    if (lastKey === text) return
    clearHost()
    const rendered = render(text)
    if (rendered != null) {
      hostNode = typeof rendered === "string" ? document.createTextNode(rendered) : rendered
      root.append(hostNode)
    }
    lastKey = text
  }

  ctx.watch((view) => {
    applyAttrs(root, view.attrs)
    const variant = view.values.variant === "caption" ? "caption" : "body"
    root.dataset.variant = variant
    const text = textOf(view.values.text)
    const render = view.host.renderText
    if (render) {
      renderHost(text, render)
    } else {
      // 原生文本：直接写 textContent，别让上一轮的宿主节点留在树里。
      clearHost()
      root.textContent = text
    }
    // `caption` 是协议里唯一"弱化"语义：字号跟底座小字同档，颜色取次要文字色。
    applyStyle(root, variant === "caption" ? { ...view.weightStyle, ...captionStyle() } : view.weightStyle)
  })

  return root
}
