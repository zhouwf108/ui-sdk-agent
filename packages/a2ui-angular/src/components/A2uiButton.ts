import { Component, computed, input, type InputSignal } from "@angular/core"
import { Button, type ButtonAction } from "@ui-sdk/angular/button"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { buttonStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { ComponentHost } from "../ComponentHost"

/** ui-sdk `Button` 驱动 A2UI 的 action；动作闭包的 Promise 直接交回部件，按钮自动 pending。 */
@Component({
  selector: "a2ui-button",
  imports: [A2uiAttrs, ComponentHost, Button],
  template: `
    <button
      uiButton
      [a2uiAttrs]="view.attrs()"
      [attr.data-a2ui-variant]="variant()"
      [attr.data-variant]="dataVariant()"
      [style]="style()"
      (action)="onAction($event)"
    >
      <!--
        按钮的前景色由部件决定（primary 是深底浅字），标签必须跟着走：
        display: contents 保证这层包装不改变原有布局（不新增一个 flex item）。
      -->
      @if (view.child(); as label) {
        <span data-a2ui-part="label" style="display: contents; color: inherit">
          <a2ui-node [node]="label" />
        </span>
      }
    </button>
  `,
})
export class A2uiButton {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly variant = computed(() => String(this.view.values().variant ?? "default"))

  /** A2UI 的三个 variant → web.css 认识的 data-variant；默认样式不加标记。 */
  protected readonly dataVariant = computed(() => {
    const variant = this.variant()
    if (variant === "primary") return "solid"
    if (variant === "borderless") return "ghost"
    return null
  })

  protected readonly style = computed(() => ({
    ...weightStyle(this.view.weight()),
    /**
     * `borderless` 的最小几何由渲染器补（ui-sdk 没有 `ghost` 变体，写了等于没写）；
     * `default` / `primary` 一律交给部件。
     */
    ...buttonStyle(this.variant()),
  }))

  protected onAction(details: ButtonAction): void {
    const action = this.view.values().action
    if (typeof action !== "function") return
    const result = (action as () => unknown)()
    // A2UI 的 action 闭包可能返回 Promise（functionCall 路由到 agent）；
    // 交给部件的 waitUntil 才能让按钮在回执到达前保持 pending。
    if (result instanceof Promise) details.waitUntil(result)
  }
}
