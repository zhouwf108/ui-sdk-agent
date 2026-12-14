import { Component, computed, input, type InputSignal } from "@angular/core"
import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { useA2uiNode } from "../reactive"

const FIT: Record<string, string> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

/** 原生 `img`：URL 走白名单，`description` 就是 alt。 */
@Component({
  selector: "a2ui-image",
  imports: [A2uiAttrs],
  template: `
    @if (src(); as url) {
      <img
        [a2uiAttrs]="view.attrs()"
        [src]="url"
        [alt]="description()"
        [attr.data-a2ui-variant]="variant()"
        [style]="style()"
      />
    } @else {
      <span data-a2ui-invalid-media hidden></span>
    }
  `,
})
export class A2uiImage {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  /** 白名单外（含 `javascript:`）直接不渲染，不依赖浏览器兜底。 */
  protected readonly src = computed(() => safeMediaUrl(this.view.values().url) || null)
  protected readonly description = computed(() => stringProp(this.view.values(), "description"))
  protected readonly variant = computed(() => stringProp(this.view.values(), "variant", "mediumFeature"))

  protected readonly style = computed(() => {
    const fit = FIT[stringProp(this.view.values(), "fit", "fill")] ?? "fill"
    const weight = this.view.weight()
    return {
      "max-width": "100%",
      "object-fit": fit,
      ...(weight === null ? {} : { "flex-grow": String(weight) }),
    }
  })
}
