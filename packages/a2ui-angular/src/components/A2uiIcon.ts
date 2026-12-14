import { Component, computed, input, type InputSignal } from "@angular/core"
import { iconPathOf, isIconName } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { useA2uiNode } from "../reactive"

/** 内置枚举画描边路径；agent 直传的 `svgPath` 是填充式，两者不能混用同一套属性。 */
@Component({
  selector: "a2ui-icon",
  imports: [A2uiAttrs],
  template: `
    @if (path(); as d) {
      <svg
        [a2uiAttrs]="svgAttrs()"
        viewBox="0 0 24 24"
        focusable="false"
        [attr.fill]="custom() ? 'currentColor' : 'none'"
        [attr.stroke]="custom() ? null : 'currentColor'"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        width="1em"
        height="1em"
        [style]="style()"
      >
        <path [attr.d]="d" />
      </svg>
    } @else {
      <span data-a2ui-invalid-icon hidden></span>
    }
  `,
})
export class A2uiIcon {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly path = computed(() => iconPathOf(this.view.values().name) || null)
  /** 有可访问名时用 `img`，否则按装饰性图标对 AT 隐藏。 */
  protected readonly labelled = computed(() => typeof this.view.ariaAttrs()["aria-label"] === "string")
  protected readonly custom = computed(() => !isIconName(this.view.values().name))

  protected readonly svgAttrs = computed<Record<string, string>>(() => {
    const base = this.view.attrs()
    return this.labelled() ? { ...base, role: "img" } : { ...base, "aria-hidden": "true" }
  })

  protected readonly style = computed(() => {
    const weight = this.view.weight()
    return {
      "flex-shrink": "0",
      ...(weight === null ? {} : { "flex-grow": String(weight) }),
    }
  })
}
