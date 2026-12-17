import { useA2uiContext } from "../context"
import { captionStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 纯文本；排版归宿主，这里只区分正文与说明文字。
 *
 * 宿主配了 `renderText` 时（典型是 Markdown），由它决定这段文本怎么渲染。
 */
export function A2uiText(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)
  const context = useA2uiContext()

  const text = () => {
    const raw = view.values().text
    return raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  }
  const variant = () => (view.values().variant === "caption" ? "caption" : "body")

  /** `caption` 是协议里唯一"弱化"语义：字号跟底座小字同档，颜色取次要文字色。 */
  const caption = () => (variant() === "caption" ? captionStyle() : undefined)

  return (
    <span
      {...view.attrs()}
      data-variant={variant()}
      style={{ ...view.weightStyle(), ...caption() }}
    >
      {context.renderText ? context.renderText(text()) : text()}
    </span>
  )
}
