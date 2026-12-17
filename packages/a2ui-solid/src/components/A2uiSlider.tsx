import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { Field, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/solid/slider"
import { numberProp, stringProp } from "@ui-sdk-a2ui/core"
import { asNumber, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 最小可操作几何。
 *
 * ui-sdk 的 Slider 是 headless 的：track 没有高度时整条滑轨是 0 像素，指针落不上去。
 * 这几条只保证「看得见、拖得动」，颜色走 `currentColor`，视觉细节仍归宿主。
 *
 * 键名必须是 kebab-case：Solid 2 的 `style` 走 `element.style.setProperty()`，
 * 驼峰键会被静默丢弃（`alignItems` 不生效）。
 */
const controlStyle: JSX.CSSProperties = {
  display: "flex",
  "align-items": "center",
  width: "100%",
  height: "1.25rem",
  "touch-action": "none",
}
const trackStyle: JSX.CSSProperties = {
  position: "relative",
  flex: "1",
  height: "0.25rem",
  "border-radius": "999px",
  background: "rgba(127, 127, 127, 0.35)",
}
const indicatorStyle: JSX.CSSProperties = { background: "currentColor", "border-radius": "999px" }
const thumbStyle: JSX.CSSProperties = {
  width: "1rem",
  height: "1rem",
  "border-radius": "999px",
  background: "currentColor",
  "box-shadow": "0 0 0 2px rgba(127, 127, 127, 0.35)",
}

/** ui-sdk `Slider`；`steps` 是离散份数，不是步长。 */
export function A2uiSlider(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const label = () => stringProp(view.values(), "label")
  const min = () => numberProp(view.values(), "min", 0)
  /** `max` 是必填项；agent 写坏时给一个可用的区间，总好过整条滑动条失效。 */
  const max = () => {
    const rawMax = numberProp(view.values(), "max", min() + 100)
    return rawMax > min() ? rawMax : min() + 100
  }
  const current = () => Math.min(Math.max(asNumber(view.values().value, min()), min()), max())

  /** 3 份 = 起点、中点、终点。协议只允许 `>= 1`，1 份没有意义，按连续处理。 */
  const step = () => {
    const steps = asNumber(view.values().steps, 0)
    if (!Number.isInteger(steps) || steps < 2) return undefined
    const stepValue = (max() - min()) / (steps - 1)
    return Number.isFinite(stepValue) && stepValue > 0 ? stepValue : undefined
  }

  const onValue = writeBack(view.set, "value", (next) => {
    const value = Array.isArray(next) ? next[0] : next
    return asNumber(value, current())
  })

  return (
    <Field {...view.dataAttrs()} invalid={invalidOf(view.valid())} style={view.weightStyle()}>
      <Show when={label()}>{(name) => <FieldLabel>{name()}</FieldLabel>}</Show>

      <Slider
        {...view.ariaAttrs()}
        value={current()}
        min={min()}
        max={max()}
        step={step()}
        onValueChange={onValue}
      >
        <SliderControl style={controlStyle}>
          <SliderTrack style={trackStyle}>
            <SliderIndicator style={indicatorStyle} />
            <SliderThumb style={thumbStyle} />
          </SliderTrack>
        </SliderControl>
        <SliderValue />
      </Slider>

      <div style={errorSlotStyle()}>
        <Show when={view.errors().length > 0}>
          <FieldError>{view.errors()[0]}</FieldError>
        </Show>
      </div>
    </Field>
  )
}
