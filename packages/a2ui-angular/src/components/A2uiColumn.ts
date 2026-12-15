import { Component, computed, input, type InputSignal } from "@angular/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { stackStyle, withWeight } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { ComponentHost } from "../ComponentHost"

/** 纵向 flex 布局。 */
@Component({
  selector: "a2ui-column",
  imports: [A2uiAttrs, ComponentHost],
  template: `
    <div [a2uiAttrs]="view.attrs()" [style]="style()">
      @for (item of view.children(); track item.instanceId) {
        <a2ui-node [node]="item" />
      }
    </div>
  `,
})
export class A2uiColumn {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly style = computed(() => withWeight(stackStyle(this.view.values(), "column"), this.view.weight()))
}
