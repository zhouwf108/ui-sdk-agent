<script setup lang="ts">
import { computed, ref } from "vue"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/vue/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { Input } from "@ui-sdk/vue/input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/vue/radio"
import { Toggle, ToggleGroup } from "@ui-sdk/vue/toggle"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, asStringList, asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { chipStyle, chipsGroupStyle, errorSlotStyle } from "../layout"

const VARIANTS = ["mutuallyExclusive", "multipleSelection"] as const
const DISPLAY_STYLES = ["checkbox", "chips"] as const

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(() => props.node)

/** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
const errorSlot = errorSlotStyle()

/**
 * `chips` 用底座的 `ToggleGroup`：官方参考实现也是 `role="group"` + `button[aria-pressed]`，
 * 语义一一对应。外观（底色、边框、选中态、键盘漫游）全部归部件，这里只补换行与间距。
 */
const chipsGroup = chipsGroupStyle()
const chip = chipStyle()

const variant = computed(() => enumProp(values.value, "variant", VARIANTS, "mutuallyExclusive"))
const displayStyle = computed(() => enumProp(values.value, "displayStyle", DISPLAY_STYLES, "checkbox"))
const label = computed(() => stringProp(values.value, "label"))
const multiple = computed(() => variant.value === "multipleSelection")
const filterable = computed(() => asBoolean(values.value.filterable))

interface Choice {
  value: string
  label: string
}

/** `options[].label` 本身也可能是绑定，`unwrapValue` 已经解过，这里只做形态收敛。 */
const options = computed<Choice[]>(() => {
  const raw = values.value.options
  if (!Array.isArray(raw)) return []
  const out: Choice[] = []
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const value = typeof record.value === "string" ? record.value : ""
    if (!value) continue
    out.push({ value, label: asText(record.label) || value })
  }
  return out
})

const selected = computed(() => asStringList(values.value.value))
const single = computed(() => selected.value[0] ?? null)

/** 过滤框是视图状态，不进 dataModel —— agent 改 dataModel 时不该被临时输入影响。 */
const filter = ref("")

const visibleOptions = computed(() => {
  const needle = filter.value.trim().toLowerCase()
  if (!needle) return options.value
  return options.value.filter((option) => option.label.toLowerCase().includes(needle))
})

function onFilter(next: unknown) {
  filter.value = asText(next)
}

const onMultiple = writeBack(set, "value", (next) => asStringList(next))
const onSingle = writeBack(set, "value", (next) => (typeof next === "string" ? [next] : []))
/** chips 与 checkbox 组回写的都是 `DynamicStringList`，`multiple` 由部件的 `multiple` 决定。 */
const onChips = writeBack(set, "value", (next) => asStringList(next))
</script>

<template>
  <Field
    v-bind="dataAttrs"
    :data-a2ui-variant="variant"
    :data-a2ui-display-style="displayStyle"
    :invalid="invalidOf(valid)"
    :style="weightStyle"
  >
    <FieldLabel v-if="label">{{ label }}</FieldLabel>

    <Input
      v-if="filterable"
      :value="filter"
      type="search"
      :placeholder="label ? `Filter ${label}` : 'Filter options'"
      @value-change="onFilter"
    />

    <ToggleGroup
      v-if="displayStyle === 'chips'"
      v-bind="ariaAttrs"
      :value="selected"
      :multiple="multiple"
      :style="chipsGroup"
      @value-change="onChips"
    >
      <Toggle
        v-for="option in visibleOptions"
        :key="option.value"
        :value="option.value"
        :style="chip"
      >
        {{ option.label }}
      </Toggle>
    </ToggleGroup>

    <CheckboxGroup v-else-if="multiple" v-bind="ariaAttrs" :value="selected" @value-change="onMultiple">
      <label v-for="option in visibleOptions" :key="option.value">
        <Checkbox :value="option.value">
          <CheckboxIndicator />
        </Checkbox>
        <span>{{ option.label }}</span>
      </label>
    </CheckboxGroup>

    <RadioGroup v-else v-bind="ariaAttrs" :value="single" @value-change="onSingle">
      <label v-for="option in visibleOptions" :key="option.value">
        <Radio :value="option.value">
          <RadioIndicator />
        </Radio>
        <span>{{ option.label }}</span>
      </label>
    </RadioGroup>

    <span v-if="visibleOptions.length === 0" data-a2ui-empty hidden />

    <div :style="errorSlot">
      <FieldError v-if="errors.length">{{ errors[0] }}</FieldError>
    </div>
  </Field>
</template>
