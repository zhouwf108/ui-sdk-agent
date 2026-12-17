import { Component, computed, input, signal, type InputSignal } from "@angular/core"
import { NgTemplateOutlet } from "@angular/common"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { captionStyle } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus, ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { injectA2uiContext } from "../context"
import { useA2uiNode } from "../reactive"

/**
 * 原生 `audio`；描述既是可见标题，也是播放器的可访问名。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管（描述标题仍然保留）。
 */
@Component({
  selector: "a2ui-audio-player",
  imports: [A2uiAttrs, NgTemplateOutlet],
  template: `
    @if (src(); as url) {
      <div [a2uiAttrs]="view.dataAttrs()" [style]="style()">
        @if (description()) {
          <span data-a2ui-audio-description="" [style]="caption">{{ description() }}</span>
        }
        <audio
          [a2uiAttrs]="audioAttrs()"
          [src]="url"
          controls
          preload="metadata"
          [hidden]="fallback() !== null"
          (loadedmetadata)="onLoaded()"
          (error)="onError()"
        ></audio>
        @if (fallback(); as view) {
          <ng-container
            [ngTemplateOutlet]="view.template"
            [ngTemplateOutletContext]="{ $implicit: view.state }"
          />
        }
      </div>
    } @else {
      <span data-a2ui-invalid-media hidden></span>
    }
  `,
})
export class A2uiAudioPlayer {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)
  private readonly context = injectA2uiContext()

  protected readonly src = computed(() => safeMediaUrl(this.view.values().url) || null)
  protected readonly description = computed(() => stringProp(this.view.values(), "description"))

  /** 描述是次要文字：跟 `Text` 的 `caption` 同一档。 */
  protected readonly caption = captionStyle()

  /** 描述优先做可访问名；`@accessibility.label` 显式写了就不覆盖。 */
  protected readonly audioAttrs = computed(() => {
    const attrs = this.view.ariaAttrs()
    const label = attrs["aria-label"]
    const description = this.description()
    return label || !description ? attrs : { ...attrs, "aria-label": description }
  })

  protected readonly style = computed(() => {
    const weight = this.view.weight()
    return {
      display: "flex",
      "flex-direction": "column",
      gap: "0.25rem",
      ...(weight === null ? {} : { "flex-grow": String(weight) }),
    }
  })

  private readonly status = signal<A2uiMediaStatus>("loading")

  protected readonly fallback = computed(() => {
    const hook = this.context.renderMediaFallback
    const state = mediaFallbackStateOf(this.node(), this.view.values(), this.status())
    const template = hook && state ? hook(state) : null
    return template && state ? { template, state } : null
  })

  protected onLoaded(): void {
    this.status.set("loaded")
  }

  protected onError(): void {
    this.status.set("error")
  }
}
