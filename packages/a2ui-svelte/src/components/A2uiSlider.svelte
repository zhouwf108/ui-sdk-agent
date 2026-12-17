<script lang="ts">
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import {
    Slider,
    SliderControl,
    SliderIndicator,
    SliderThumb,
    SliderTrack,
    SliderValue,
  } from "@ui-sdk/svelte/slider"
  import { numberProp, stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { asNumber, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"
  import { errorSlotStyle } from "../layout"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  /**
   * 最小可操作几何。
   *
   * ui-sdk 的 Slider 是 headless 的：track 没有高度时整条滑轨是 0 像素，指针落不上去。
   * 这几条只保证「看得见、拖得动」，颜色走 `currentColor`，视觉细节仍归宿主。
   */
  const controlStyle: A2uiStyle = {
    display: "flex",
    alignItems: "center",
    width: "100%",
    height: "1.25rem",
    touchAction: "none",
  }
  const trackStyle: A2uiStyle = {
    position: "relative",
    flex: "1",
    height: "0.25rem",
    borderRadius: "999px",
    background: "rgba(127, 127, 127, 0.35)",
  }
  const indicatorStyle: A2uiStyle = { background: "currentColor", borderRadius: "999px" }
  const thumbStyle: A2uiStyle = {
    width: "1rem",
    height: "1rem",
    borderRadius: "999px",
    background: "currentColor",
    boxShadow: "0 0 0 2px rgba(127, 127, 127, 0.35)",
  }

  const label = $derived(stringProp(view.values, "label"))
  const min = $derived(numberProp(view.values, "min", 0))
  /** `max` 是必填项；agent 写坏时给一个可用的区间，总好过整条滑动条失效。 */
  const max = $derived.by(() => {
    const rawMax = numberProp(view.values, "max", min + 100)
    return rawMax > min ? rawMax : min + 100
  })
  const current = $derived(Math.min(Math.max(asNumber(view.values.value, min), min), max))

  /** 3 份 = 起点、中点、终点。协议只允许 `>= 1`，1 份没有意义，按连续处理。 */
  const step = $derived.by(() => {
    const steps = asNumber(view.values.steps, 0)
    if (!Number.isInteger(steps) || steps < 2) return undefined
    const stepValue = (max - min) / (steps - 1)
    return Number.isFinite(stepValue) && stepValue > 0 ? stepValue : undefined
  })

  const onValue = writeBack(view.set, "value", (next) => {
    const value = Array.isArray(next) ? next[0] : next
    return asNumber(value, current)
  })
</script>

<!-- ui-sdk `Slider`；`steps` 是离散份数，不是步长。 -->
<Field {...view.dataAttrs} invalid={invalidOf(view.valid)} style={styleOf(view.weightStyle)}>
  {#if label}<FieldLabel>{label}</FieldLabel>{/if}

  <Slider
    {...view.ariaAttrs}
    value={current}
    {min}
    {max}
    {step}
    onValueChange={onValue}
  >
    <SliderControl style={styleOf(controlStyle)}>
      <SliderTrack style={styleOf(trackStyle)}>
        <SliderIndicator style={styleOf(indicatorStyle)} />
        <SliderThumb style={styleOf(thumbStyle)} />
      </SliderTrack>
    </SliderControl>
    <SliderValue />
  </Slider>

  <div style={styleOf(errorSlotStyle())}>
    {#if view.errors.length > 0}<FieldError>{view.errors[0]}</FieldError>{/if}
  </div>
</Field>
