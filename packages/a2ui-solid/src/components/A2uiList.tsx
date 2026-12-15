import { For } from "solid-js"
import { ComponentHost } from "../ComponentHost"
import { listStyle } from "@ui-sdk-a2ui/core"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 可滚动列表：只让主轴方向滚动，尺寸由宿主决定。 */
export function A2uiList(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  return (
    <div {...view.attrs()} style={{ ...view.weightStyle(), ...listStyle(view.values()), "min-width": "0" }}>
      <For each={view.children()}>{(child) => <ComponentHost node={child} />}</For>
    </div>
  )
}
