import type { CSSProperties } from "react"
import { listStyle } from "../layout"
import { ComponentHost } from "../ComponentHost"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 可滚动列表：只让主轴方向滚动，尺寸由宿主决定。 */
export function A2uiList({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle, children } = useA2uiNode(node)

  return (
    <div {...attrs} style={{ ...weightStyle, ...(listStyle(values) as CSSProperties), minWidth: 0 }}>
      {children().map((child) => (
        <ComponentHost key={child.instanceId} node={child} />
      ))}
    </div>
  )
}
