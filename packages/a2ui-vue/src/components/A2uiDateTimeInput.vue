<script setup lang="ts">
import { computed } from "vue"
import { DateInput } from "@ui-sdk/vue/date-input"
import { Field, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { TimeInput } from "@ui-sdk/vue/time-input"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, asText, invalidOf, isoBound, writeBack } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { errorSlotStyle, invalidFieldStyle } from "../layout"

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(() => props.node)

/** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
const errorSlot = errorSlotStyle()

const label = computed(() => stringProp(values.value, "label"))
const withDate = computed(() => asBoolean(values.value.enableDate))
const withTime = computed(() => asBoolean(values.value.enableTime))

/** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
const invalid = computed(() => invalidOf(valid.value))
const invalidStyle = computed(() => invalidFieldStyle(invalid.value))

/**
 * 三种形态都落到同一个 ISO 8601 值上：
 * - 只有时间 → `TimeInput`
 * - 日期（含「日期 + 时间」）→ `DateInput`，`granularity: "minute"` 就是带时间的输入
 *
 * 没有走 `DatePicker`：日历弹层要么引入 Popover 组合，要么把选择器塞进 surface，
 * 而 `DateInput` 的键盘分段输入在受控场景下更稳，也不需要额外的打开/关闭状态。
 */
const mode = computed<"date" | "datetime" | "time">(() => {
  if (withDate.value && withTime.value) return "datetime"
  if (withTime.value) return "time"
  return "date"
})

const current = computed(() => asText(values.value.value))

const min = computed(() =>
  mode.value === "time" ? isoBound(values.value.min, "time") : isoBound(values.value.min, "date"),
)
const max = computed(() =>
  mode.value === "time" ? isoBound(values.value.max, "time") : isoBound(values.value.max, "date"),
)

/** 协议里没设时是空串；部件用 `null` 表示"还没填"。 */
const onValue = writeBack(set, "value", (next) => (next == null ? "" : String(next)))
</script>

<template>
  <Field v-bind="dataAttrs" :data-a2ui-mode="mode" :invalid="invalid" :style="weightStyle">
    <FieldLabel v-if="label">{{ label }}</FieldLabel>

    <TimeInput
      v-if="mode === 'time'"
      v-bind="ariaAttrs"
      :value="current || null"
      granularity="minute"
      :style="invalidStyle"
      :min="min"
      :max="max"
      @value-change="onValue"
    />
    <DateInput
      v-else
      v-bind="ariaAttrs"
      :value="current || null"
      :granularity="mode === 'datetime' ? 'minute' : 'day'"
      :style="invalidStyle"
      :min="min"
      :max="max"
      @value-change="onValue"
    />

    <div :style="errorSlot">
      <FieldError v-if="errors.length">{{ errors[0] }}</FieldError>
    </div>
  </Field>
</template>
