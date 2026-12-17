<script setup lang="ts">
import { computed } from "vue"
import { Field, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/vue/slider"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { numberProp, stringProp } from "@ui-sdk-a2ui/core"
import { asNumber, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { errorSlotStyle } from "../layout"

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(() => props.node)

/** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
const errorSlot = errorSlotStyle()

const label = computed(() => stringProp(values.value, "label"))
const min = computed(() => numberProp(values.value, "min", 0))
/** `max` 是必填项；agent 写坏时给一个可用的区间，总好过整条滑动条失效。 */
const max = computed(() => {
  const raw = numberProp(values.value, "max", min.value + 100)
  return raw > min.value ? raw : min.value + 100
})
const current = computed(() => Math.min(Math.max(asNumber(values.value.value, min.value), min.value), max.value))

/**
 * `steps` 是「离散份数」而不是步长：3 份 = 起点、中点、终点。
 * 协议只允许 `>= 1`，1 份没有意义，按连续处理。
 */
const step = computed<number | undefined>(() => {
  const steps = asNumber(values.value.steps, 0)
  if (!Number.isInteger(steps) || steps < 2) return undefined
  const raw = (max.value - min.value) / (steps - 1)
  return Number.isFinite(raw) && raw > 0 ? raw : undefined
})

const onValue = writeBack(set, "value", (next) => {
  const value = Array.isArray(next) ? next[0] : next
  return asNumber(value, current.value)
})

/**
 * 最小可操作几何。
 *
 * ui-sdk 的 Slider 是 headless 的：track 没有高度时整条滑轨是 0 像素，指针落不上去。
 * 这几条只保证「看得见、拖得动」，颜色走 `currentColor`，视觉细节仍归宿主。
 */
const controlStyle = {
  display: "flex",
  alignItems: "center",
  width: "100%",
  height: "1.25rem",
  touchAction: "none",
} as const
const trackStyle = {
  position: "relative",
  flex: "1",
  height: "0.25rem",
  borderRadius: "999px",
  background: "rgba(127, 127, 127, 0.35)",
} as const
const indicatorStyle = { background: "currentColor", borderRadius: "999px" } as const
const thumbStyle = {
  width: "1rem",
  height: "1rem",
  borderRadius: "999px",
  background: "currentColor",
  boxShadow: "0 0 0 2px rgba(127, 127, 127, 0.35)",
} as const
</script>

<template>
  <Field v-bind="dataAttrs" :invalid="invalidOf(valid)" :style="weightStyle">
    <FieldLabel v-if="label">{{ label }}</FieldLabel>

    <Slider
      v-bind="ariaAttrs"
      :value="current"
      :min="min"
      :max="max"
      :step="step"
      @value-change="onValue"
    >
      <SliderControl :style="controlStyle">
        <SliderTrack :style="trackStyle">
          <SliderIndicator :style="indicatorStyle" />
          <SliderThumb :style="thumbStyle" />
        </SliderTrack>
      </SliderControl>
      <SliderValue />
    </Slider>

    <div :style="errorSlot">
      <FieldError v-if="errors.length">{{ errors[0] }}</FieldError>
    </div>
  </Field>
</template>
