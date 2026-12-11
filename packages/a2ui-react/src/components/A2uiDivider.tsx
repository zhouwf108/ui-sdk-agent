import { Separator } from "@ui-sdk/react/separator"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** ui-sdk `Separator` 是 headless 的：给一条最小可见的线，视觉细节仍归宿主。 */
export function A2uiDivider({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)

  const orientation = values.axis === "vertical" ? "vertical" : "horizontal"
  const lineStyle =
    orientation === "vertical"
      ? { borderLeft: "1px solid currentColor", alignSelf: "stretch" }
      : { borderTop: "1px solid currentColor", width: "100%" }

  return <Separator {...attrs} orientation={orientation} style={{ ...weightStyle, ...lineStyle }} />
}
