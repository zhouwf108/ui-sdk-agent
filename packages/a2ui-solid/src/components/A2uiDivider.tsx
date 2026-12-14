import { Separator } from "@ui-sdk/solid/separator"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** ui-sdk `Separator` 是 headless 的：给一条最小可见的线，视觉细节仍归宿主。 */
export function A2uiDivider(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const orientation = () => (view.values().axis === "vertical" ? "vertical" : "horizontal")
  const lineStyle = () =>
    orientation() === "vertical"
      ? { "border-left": "1px solid currentColor", "align-self": "stretch" }
      : { "border-top": "1px solid currentColor", width: "100%" }

  return <Separator {...view.attrs()} orientation={orientation()} style={{ ...view.weightStyle(), ...lineStyle() }} />
}
