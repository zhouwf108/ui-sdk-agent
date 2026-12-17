import { Component, computed, input, signal, type InputSignal } from "@angular/core"
import { NgTemplateOutlet } from "@angular/common"
import { mediaFallbackStateOf, safeMediaUrl } from "@ui-sdk-a2ui/core"
import { videoStyle } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus, ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { injectA2uiContext } from "../context"
import { useA2uiNode } from "../reactive"

/**
 * 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管；
 * `<video>` 仍然挂在 DOM 里（只是 `hidden`），否则拿不到 loadedmetadata / error。
 */
@Component({
  selector: "a2ui-video",
  imports: [A2uiAttrs, NgTemplateOutlet],
  template: `
    @if (src(); as url) {
      <video
        [a2uiAttrs]="view.attrs()"
        [src]="url"
        [attr.poster]="poster()"
        controls
        preload="metadata"
        playsinline
        [hidden]="fallback() !== null"
        [style]="style()"
        (loadedmetadata)="onLoaded()"
        (error)="onError()"
      ></video>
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
export class A2uiVideo {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)
  private readonly context = injectA2uiContext()

  protected readonly src = computed(() => safeMediaUrl(this.view.values().url) || null)
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  protected readonly poster = computed(() => safeMediaUrl(this.view.values().posterUrl) || null)

  protected readonly style = computed(() => {
    const weight = this.view.weight()
    // `<video>` 默认是 inline 元素：不撑满容器时比容器窄，还在基线上留一条缝。
    return { ...videoStyle(), ...(weight === null ? {} : { "flex-grow": String(weight) }) }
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
