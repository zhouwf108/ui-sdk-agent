import { Component, computed, input, type InputSignal } from "@angular/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { cardStyle } from "@ui-sdk-a2ui/core"
import { withWeight } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { ComponentHost } from "../ComponentHost"

/** 单子节点的分组容器。 */
@Component({
  selector: "a2ui-card",
  imports: [A2uiAttrs, ComponentHost],
  template: `
    <div [a2uiAttrs]="view.attrs()" [style]="style()">
      @if (view.child(); as content) {
        <a2ui-node [node]="content" />
      }
    </div>
  `,
})
export class A2uiCard {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly style = computed(() => withWeight(cardStyle(), this.view.weight()))
}
