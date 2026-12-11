import type { CSSProperties } from "react"
import { stackStyle } from "../layout"
import { ComponentHost } from "../ComponentHost"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 横向 flex 布局；间距与视觉由宿主决定。 */
export function A2uiRow({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle, children } = useA2uiNode(node)

  return (
    <div {...attrs} style={{ ...weightStyle, ...(stackStyle(values, "row") as CSSProperties) }}>
      {children().map((child) => (
        <ComponentHost key={child.instanceId} node={child} />
      ))}
    </div>
  )
}
