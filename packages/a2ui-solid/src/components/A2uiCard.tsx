import { Show } from "solid-js"
import { ComponentHost } from "../ComponentHost"
import { cardStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 单子节点的分组容器。 */
export function A2uiCard(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  return (
    <div {...view.attrs()} style={{ ...cardStyle(), ...view.weightStyle() }}>
      <Show when={view.child()}>{(content) => <ComponentHost node={content()} />}</Show>
    </div>
  )
}
