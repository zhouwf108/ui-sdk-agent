import { Component, computed, input, type InputSignal } from "@angular/core"
import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { useA2uiNode } from "../reactive"

/** 原生 `audio`；描述既是可见标题，也是播放器的可访问名。 */
@Component({
  selector: "a2ui-audio-player",
  imports: [A2uiAttrs],
  template: `
    @if (src(); as url) {
      <div [a2uiAttrs]="view.dataAttrs()" [style]="style()">
        @if (description()) {
          <span data-a2ui-audio-description="">{{ description() }}</span>
        }
        <audio [a2uiAttrs]="audioAttrs()" [src]="url" controls preload="metadata"></audio>
      </div>
    } @else {
      <span data-a2ui-invalid-media hidden></span>
    }
  `,
})
export class A2uiAudioPlayer {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly src = computed(() => safeMediaUrl(this.view.values().url) || null)
  protected readonly description = computed(() => stringProp(this.view.values(), "description"))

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
}
