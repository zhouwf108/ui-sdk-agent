import { ComponentHost } from "../ComponentHost"
import { cardStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 单子节点的分组容器。 */
export function A2uiCard({ node }: A2uiNodeProps) {
  const { attrs, weightStyle, child } = useA2uiNode(node)

  const content = child()
  return (
    <div {...attrs} style={{ ...cardStyle(), ...weightStyle }}>
      {content ? <ComponentHost node={content} /> : null}
    </div>
  )
}
