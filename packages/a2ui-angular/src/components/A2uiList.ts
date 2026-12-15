import { Component, computed, input, type InputSignal } from "@angular/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { listStyle, withWeight } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { ComponentHost } from "../ComponentHost"

/** 可滚动列表：只让主轴方向滚动，尺寸由宿主决定。 */
@Component({
  selector: "a2ui-list",
  imports: [A2uiAttrs, ComponentHost],
  template: `
    <div [a2uiAttrs]="view.attrs()" [style]="style()">
      @for (item of view.children(); track item.instanceId) {
        <a2ui-node [node]="item" />
      }
    </div>
  `,
})
export class A2uiList {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly style = computed(() => {
    const style = listStyle(this.view.values())
    style["min-width"] = "0"
    return withWeight(style, this.view.weight())
  })
}
