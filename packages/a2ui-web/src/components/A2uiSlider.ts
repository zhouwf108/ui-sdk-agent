import { numberProp, stringProp } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import type { UiFieldElement, UiSliderElement } from "@ui-sdk/web/events"
import { applyAttrs, applyStyle, mergeStyle, setErrorMessage, setHidden, uiElement } from "../dom"
import { asNumber, cancelable, eventValue, invalidOf, writeBack } from "../inputs"
import type { A2uiComponentRenderer } from "../types"

/**
 * 最小可操作几何。
 *
 * ui-sdk 的 Slider 是 headless 的：track 没有高度时整条滑轨是 0 像素，指针落不上去。
 * 这几条只保证「看得见、拖得动」，颜色走 `currentColor`，视觉细节仍归宿主。
 * 上游会给轨道/滑块写自己的 `style`（定位），所以只补属性、不重写整个样式。
 */
const CONTROL_STYLE = { display: "flex", alignItems: "center", width: "100%", height: "1.25rem", touchAction: "none" }
const TRACK_STYLE = {
  position: "relative",
  flex: "1",
  height: "0.25rem",
  borderRadius: "999px",
  background: "rgba(127, 127, 127, 0.35)",
}
const INDICATOR_STYLE = { background: "currentColor", borderRadius: "999px" }
const THUMB_STYLE = {
  width: "1rem",
  height: "1rem",
  borderRadius: "999px",
  background: "currentColor",
  boxShadow: "0 0 0 2px rgba(127, 127, 127, 0.35)",
}

/** ui-sdk `Slider`；`steps` 是离散份数，不是步长。 */
export const A2uiSlider: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiFieldElement>("ui-field")
  const label = uiElement("ui-field-label")
  const slider = uiElement<UiSliderElement>("ui-slider")
  const control = uiElement("ui-slider-control")
  const track = uiElement("ui-slider-track")
  const indicator = uiElement("ui-slider-indicator")
  const thumb = uiElement("ui-slider-thumb")
  const value = uiElement("ui-slider-value")
  const error = uiElement("ui-field-error")
  // 错误槽常驻：只切文案，提示出现/消失时字段高度不变。
  mergeStyle(error, errorSlotStyle())

  mergeStyle(control, CONTROL_STYLE)
  mergeStyle(track, TRACK_STYLE)
  mergeStyle(indicator, INDICATOR_STYLE)
  mergeStyle(thumb, THUMB_STYLE)

  track.append(indicator, thumb)
  control.append(track)
  slider.append(control, value)
  root.append(label, slider, error)

  const write = writeBack((key, next) => ctx.set(key, next), "value", (next) => {
    const single = Array.isArray(next) ? next[0] : next
    return asNumber(single, asNumber(ctx.values.value, 0))
  })

  slider.addEventListener("valuechange", (event) => {
    const next = eventValue(event)
    const single = Array.isArray(next) ? next[0] : next
    if (single === asNumber(ctx.values.value, Number.NaN)) return
    write(next, cancelable(event))
  })

  ctx.watch((view) => {
    const labelText = stringProp(view.values, "label")
    const min = numberProp(view.values, "min", 0)
    /** `max` 是必填项；agent 写坏时给一个可用的区间，总好过整条滑动条失效。 */
    const rawMax = numberProp(view.values, "max", min + 100)
    const max = rawMax > min ? rawMax : min + 100
    const current = Math.min(Math.max(asNumber(view.values.value, min), min), max)
    const message = view.errors[0] ?? ""

    /** 3 份 = 起点、中点、终点。协议只允许 `>= 1`，1 份没有意义，按连续处理。 */
    const steps = asNumber(view.values.steps, 0)
    const rawStep = Number.isInteger(steps) && steps >= 2 ? (max - min) / (steps - 1) : undefined
    const step = rawStep !== undefined && Number.isFinite(rawStep) && rawStep > 0 ? rawStep : undefined

    applyAttrs(root, view.dataAttrs)
    root.invalid = invalidOf(view.valid)
    applyStyle(root, view.weightStyle)

    label.textContent = labelText
    setHidden(label, !labelText)

    // aria 落在真正的滑块上（`<ui-slider>` 自带 role="group"，内部 range input 才是控件）。
    applyAttrs(slider, view.ariaAttrs)
    slider.min = min
    slider.max = max
    if (step === undefined) slider.removeAttribute("step")
    else slider.step = step
    if (slider.value !== current) slider.value = current

    setErrorMessage(error, message)
  })

  return root
}
