import { Component, computed, input, type InputSignal } from "@angular/core"
import { Field, FieldError, FieldLabel } from "@ui-sdk/angular/field"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/angular/slider"
import { numberProp, stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { asNumber, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

/**
 * 最小可操作几何。
 *
 * ui-sdk 的 Slider 是 headless 的：track 没有高度时整条滑轨是 0 像素，指针落不上去。
 * 这几条只保证「看得见、拖得动」，颜色用 `currentColor`，视觉细节仍归宿主。
 */
const CONTROL: Record<string, string> = {
  display: "flex",
  "align-items": "center",
  width: "100%",
  height: "1.25rem",
  "touch-action": "none",
}
const TRACK: Record<string, string> = {
  position: "relative",
  flex: "1",
  height: "0.25rem",
  "border-radius": "999px",
  background: "rgba(127, 127, 127, 0.35)",
}
const INDICATOR: Record<string, string> = { background: "currentColor", "border-radius": "999px" }
const THUMB: Record<string, string> = {
  width: "1rem",
  height: "1rem",
  "border-radius": "999px",
  background: "currentColor",
  "box-shadow": "0 0 0 2px rgba(127, 127, 127, 0.35)",
}

/** ui-sdk `Slider`；`steps` 是离散份数，不是步长。 */
@Component({
  selector: "a2ui-slider",
  imports: [
    A2uiAttrs,
    Field,
    FieldError,
    FieldLabel,
    Slider,
    SliderControl,
    SliderIndicator,
    SliderThumb,
    SliderTrack,
    SliderValue,
  ],
  template: `
    <div uiField [a2uiAttrs]="view.dataAttrs()" [invalid]="invalid()" [style]="style()">
      @if (label()) {
        <label uiFieldLabel>{{ label() }}</label>
      }

      <div uiSlider [value]="current()" [min]="min()" [max]="max()" [step]="step()" (beforeValueChange)="writeValue($event.value, $event)">
        <div uiSliderControl [style]="control">
          <div uiSliderTrack [style]="track">
            <div uiSliderIndicator [style]="indicator"></div>
            <div uiSliderThumb [aria-label]="ariaLabel()" [style]="thumb"></div>
          </div>
        </div>
        <output uiSliderValue></output>
      </div>

      <div [style]="errorSlot">
        @if (view.errors().length > 0) {
          <div uiFieldError>{{ view.errors()[0] }}</div>
        }
      </div>
    </div>
  `,
})
export class A2uiSlider {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly control = CONTROL
  protected readonly track = TRACK
  protected readonly indicator = INDICATOR
  protected readonly thumb = THUMB

  protected readonly label = computed(() => stringProp(this.view.values(), "label"))
  protected readonly min = computed(() => numberProp(this.view.values(), "min", 0))
  protected readonly max = computed(() => {
    const min = this.min()
    /** `max` 是必填项；agent 写坏时给一个可用的区间，总好过整条滑动条失效。 */
    const raw = numberProp(this.view.values(), "max", min + 100)
    return raw > min ? raw : min + 100
  })
  protected readonly current = computed(() =>
    Math.min(Math.max(asNumber(this.view.values().value, this.min()), this.min()), this.max()),
  )
  protected readonly step = computed(() => {
    /** 3 份 = 起点、中点、终点。协议只允许 `>= 1`，1 份没有意义，按连续处理。 */
    const steps = asNumber(this.view.values().steps, 0)
    if (!Number.isInteger(steps) || steps < 2) return undefined
    const step = (this.max() - this.min()) / (steps - 1)
    return Number.isFinite(step) && step > 0 ? step : undefined
  })
  protected readonly invalid = computed(() => invalidOf(this.view.valid()))
  protected readonly style = computed(() => weightStyle(this.view.weight()))

  /** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
  protected readonly errorSlot = errorSlotStyle()

  /** ui-sdk 的 Slider 根节点不接 `aria-label`，它落到真正可聚焦的 thumb 上。 */
  protected readonly ariaLabel = computed(() => this.view.ariaAttrs()["aria-label"])

  protected readonly writeValue = writeBack(this.view.set, "value", (next) => {
    const value = Array.isArray(next) ? next[0] : next
    return asNumber(value, this.current())
  })
}
