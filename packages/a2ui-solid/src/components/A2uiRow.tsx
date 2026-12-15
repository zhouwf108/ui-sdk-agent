import { For } from "solid-js"
import { ComponentHost } from "../ComponentHost"
import { stackStyle } from "@ui-sdk-a2ui/core"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 横向 flex 布局；间距与视觉由宿主决定。 */
export function A2uiRow(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  return (
    <div {...view.attrs()} style={{ ...view.weightStyle(), ...stackStyle(view.values(), "row") }}>
      <For each={view.children()}>{(child) => <ComponentHost node={child} />}</For>
    </div>
  )
}
