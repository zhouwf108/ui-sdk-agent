import type { CSSProperties } from "react"
import { stackStyle } from "../layout"
import { ComponentHost } from "../ComponentHost"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 纵向 flex 布局。 */
export function A2uiColumn({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle, children } = useA2uiNode(node)

  return (
    <div {...attrs} style={{ ...weightStyle, ...(stackStyle(values, "column") as CSSProperties) }}>
      {children().map((child) => (
        <ComponentHost key={child.instanceId} node={child} />
      ))}
    </div>
  )
}
