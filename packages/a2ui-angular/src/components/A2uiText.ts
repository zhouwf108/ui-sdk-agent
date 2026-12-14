import { Component, computed, input, type InputSignal } from "@angular/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { weightStyle } from "../layout"
import { useA2uiNode } from "../reactive"

/** 纯文本；排版归宿主，这里只区分正文与说明文字。 */
@Component({
  selector: "a2ui-text",
  imports: [A2uiAttrs],
  template: `<span [a2uiAttrs]="view.attrs()" [attr.data-variant]="variant()" [style]="style()">{{ text() }}</span>`,
})
export class A2uiText {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly text = computed(() => {
    const raw = this.view.values().text
    return raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  })

  protected readonly variant = computed(() => (this.view.values().variant === "caption" ? "caption" : "body"))

  protected readonly style = computed(() => weightStyle(this.view.weight()))
}
