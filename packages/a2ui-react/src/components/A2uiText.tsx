import { useA2uiContext } from "../context"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 纯文本；排版归宿主，这里只区分正文与说明文字。
 *
 * 宿主配了 `renderText` 时（典型是 Markdown），由它决定这段文本怎么渲染。
 */
export function A2uiText({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)
  const { renderText } = useA2uiContext()

  const raw = values.text
  const text = raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  const variant = values.variant === "caption" ? "caption" : "body"

  return (
    <span {...attrs} data-variant={variant} style={weightStyle}>
      {renderText ? renderText(text) : text}
    </span>
  )
}
