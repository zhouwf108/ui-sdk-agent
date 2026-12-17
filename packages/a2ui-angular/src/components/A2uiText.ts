import { Component, computed, input, type InputSignal } from "@angular/core"
import { NgTemplateOutlet } from "@angular/common"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { injectA2uiContext } from "../context"
import { useA2uiNode } from "../reactive"
import { captionStyle } from "@ui-sdk-a2ui/core"
import { weightStyle } from "@ui-sdk-a2ui/core"

/**
 * 纯文本；排版归宿主，这里只区分正文与说明文字。
 *
 * 宿主配了 `renderText` 时（典型是 Markdown），用它的 `TemplateRef` 渲染这段文本；
 * 模板用 `let-text` 拿到文本（`$implicit` 上下文）。
 */
@Component({
  selector: "a2ui-text",
  imports: [A2uiAttrs, NgTemplateOutlet],
  template: `
    <span [a2uiAttrs]="view.attrs()" [attr.data-variant]="variant()" [style]="style()">
      @if (hostText(); as template) {
        <ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="hostContext()" />
      } @else {
        <ng-container>{{ text() }}</ng-container>
      }
    </span>
  `,
})
export class A2uiText {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)
  private readonly context = injectA2uiContext()

  protected readonly text = computed(() => {
    const raw = this.view.values().text
    return raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  })

  protected readonly variant = computed(() => (this.view.values().variant === "caption" ? "caption" : "body"))

  protected readonly style = computed(() => ({
    ...weightStyle(this.view.weight()),
    // `caption` 是协议里唯一"弱化"语义：字号跟底座小字同档，颜色取次要文字色。
    ...(this.variant() === "caption" ? captionStyle() : {}),
  }))

  /** 钩子返回 `TemplateRef`；没有钩子或返回 `null` 时走插值。 */
  protected readonly hostText = computed(() => this.context.renderText?.(this.text()) ?? null)

  /** 模板上下文：`<ng-template #md let-text>` 里的 `text`。 */
  protected readonly hostContext = computed(() => ({ $implicit: this.text() }))
}
