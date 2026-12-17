import { Component, computed, input, signal, type InputSignal } from "@angular/core"
import { NgTemplateOutlet } from "@angular/common"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { imageVariantStyle } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus, ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { injectA2uiContext } from "../context"
import { useA2uiNode } from "../reactive"

const FIT: Record<string, string> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

/**
 * 原生 `img`：URL 走白名单，`description` 就是 alt。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管；
 * `<img>` 仍然挂在 DOM 里（只是 `hidden`），否则拿不到 load / error 事件。
 */
@Component({
  selector: "a2ui-image",
  imports: [A2uiAttrs, NgTemplateOutlet],
  template: `
    @if (src(); as url) {
      <img
        [a2uiAttrs]="view.attrs()"
        [src]="url"
        [alt]="description()"
        [attr.data-a2ui-variant]="variant()"
        [hidden]="fallback() !== null"
        [style]="style()"
        (load)="onLoad()"
        (error)="onError()"
      />
      @if (fallback(); as view) {
        <ng-container
          [ngTemplateOutlet]="view.template"
          [ngTemplateOutletContext]="{ $implicit: view.state }"
        />
      }
    } @else {
      <span data-a2ui-invalid-media hidden></span>
    }
  `,
})
export class A2uiImage {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)
  private readonly context = injectA2uiContext()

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
      // `variant` 是协议字段（icon / avatar / smallFeature / ...），不给尺寸就只有满宽大图。
      ...imageVariantStyle(this.variant()),
      ...(weight === null ? {} : { "flex-grow": String(weight) }),
    }
  })

  private readonly status = signal<A2uiMediaStatus>("loading")

  protected readonly fallback = computed(() => {
    const hook = this.context.renderMediaFallback
    const state = mediaFallbackStateOf(this.node(), this.view.values(), this.status(), "mediumFeature")
    const template = hook && state ? hook(state) : null
    return template && state ? { template, state } : null
  })

  protected onLoad(): void {
    this.status.set("loaded")
  }

  protected onError(): void {
    this.status.set("error")
  }
}
