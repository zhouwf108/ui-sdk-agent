import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/react/slider"
import { numberProp, stringProp } from "@ui-sdk-a2ui/core"
import { asNumber, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 最小可操作几何。
 *
 * ui-sdk 的 Slider 是 headless 的：track 没有高度时整条滑轨是 0 像素，指针落不上去。
 * 这几条只保证「看得见、拖得动」，颜色走 `currentColor`，视觉细节仍归宿主。
 */
const controlStyle = { display: "flex", alignItems: "center", width: "100%", height: "1.25rem", touchAction: "none" } as const
const trackStyle = { position: "relative", flex: "1", height: "0.25rem", borderRadius: "999px", background: "rgba(127, 127, 127, 0.35)" } as const
const indicatorStyle = { background: "currentColor", borderRadius: "999px" } as const
const thumbStyle = {
  width: "1rem",
  height: "1rem",
  borderRadius: "999px",
  background: "currentColor",
  boxShadow: "0 0 0 2px rgba(127, 127, 127, 0.35)",
} as const

/** ui-sdk `Slider`；`steps` 是离散份数，不是步长。 */
export function A2uiSlider({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(node)

  const label = stringProp(values, "label")
  const min = numberProp(values, "min", 0)
  /** `max` 是必填项；agent 写坏时给一个可用的区间，总好过整条滑动条失效。 */
  const rawMax = numberProp(values, "max", min + 100)
  const max = rawMax > min ? rawMax : min + 100
  const current = Math.min(Math.max(asNumber(values.value, min), min), max)

  /** 3 份 = 起点、中点、终点。协议只允许 `>= 1`，1 份没有意义，按连续处理。 */
  const steps = asNumber(values.steps, 0)
  const stepValue = Number.isInteger(steps) && steps >= 2 ? (max - min) / (steps - 1) : undefined
  const step = stepValue !== undefined && Number.isFinite(stepValue) && stepValue > 0 ? stepValue : undefined

  const onValue = writeBack(set, "value", (next) => {
    const value = Array.isArray(next) ? next[0] : next
    return asNumber(value, current)
  })

  return (
    <Field {...(dataAttrs as Record<string, string>)} invalid={invalidOf(valid)} style={weightStyle}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}

      <Slider
        {...(ariaAttrs as Record<string, string>)}
        value={current}
        min={min}
        max={max}
        step={step}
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
        {errors.length > 0 ? <FieldError>{errors[0]}</FieldError> : null}
      </div>
    </Field>
  )
}
