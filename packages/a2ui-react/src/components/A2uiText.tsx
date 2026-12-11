import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 纯文本；排版归宿主，这里只区分正文与说明文字。 */
export function A2uiText({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)

  const raw = values.text
  const text = raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  const variant = values.variant === "caption" ? "caption" : "body"

  return (
    <span {...attrs} data-variant={variant} style={weightStyle}>
      {text}
    </span>
  )
}
