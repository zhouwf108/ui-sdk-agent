import { Component, computed, input, type InputSignal } from "@angular/core"
import { Separator } from "@ui-sdk/angular/separator"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { withWeight } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

/** ui-sdk `Separator` 是 headless 的：给一条最小可见的线，视觉细节仍归宿主。 */
@Component({
  selector: "a2ui-divider",
  imports: [A2uiAttrs, Separator],
  template: `<div uiSeparator [a2uiAttrs]="view.attrs()" [orientation]="orientation()" [style]="style()"></div>`,
})
export class A2uiDivider {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly orientation = computed<"horizontal" | "vertical">(() =>
    this.view.values().axis === "vertical" ? "vertical" : "horizontal",
  )

  protected readonly style = computed(() => {
    const line: Record<string, string> =
      this.orientation() === "vertical"
        ? { "border-left": "1px solid currentColor", "align-self": "stretch" }
        : { "border-top": "1px solid currentColor", width: "100%" }
    return withWeight(line, this.view.weight())
  })
}
