import { Component, computed, input, type InputSignal } from "@angular/core"
import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { useA2uiNode } from "../reactive"

/** 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。 */
@Component({
  selector: "a2ui-video",
  imports: [A2uiAttrs],
  template: `
    @if (src(); as url) {
      <video
        [a2uiAttrs]="view.attrs()"
        [src]="url"
        [attr.poster]="poster()"
        controls
        preload="metadata"
        playsinline
        [style]="style()"
      ></video>
    } @else {
      <span data-a2ui-invalid-media hidden></span>
    }
  `,
})
export class A2uiVideo {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly src = computed(() => safeMediaUrl(this.view.values().url) || null)
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  protected readonly poster = computed(() => safeMediaUrl(this.view.values().posterUrl) || null)

  protected readonly style = computed(() => {
    const weight = this.view.weight()
    return { "max-width": "100%", ...(weight === null ? {} : { "flex-grow": String(weight) }) }
  })
}
