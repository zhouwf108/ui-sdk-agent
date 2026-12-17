<script setup lang="ts">
import { computed } from "vue"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/vue/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { errorSlotStyle } from "../layout"

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(() => props.node)

/** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
const errorSlot = errorSlotStyle()

const label = computed(() => stringProp(values.value, "label"))
const checked = computed(() => asBoolean(values.value.value))

/** `value` 是 DynamicBoolean：写回布尔值，而不是字符串。 */
const onChecked = writeBack(set, "value", (next) => next === true)
</script>

<template>
  <Field v-bind="dataAttrs" :invalid="invalidOf(valid)" :style="weightStyle">
    <!-- FieldLabel 放在控件之后：点标签切换勾选，这是 ui-sdk 在 Field 内约定的顺序。 -->
    <Checkbox v-bind="ariaAttrs" :checked="checked" @checked-change="onChecked">
      <CheckboxIndicator />
    </Checkbox>
    <FieldLabel v-if="label">{{ label }}</FieldLabel>
    <div :style="errorSlot">
      <FieldError v-if="errors.length">{{ errors[0] }}</FieldError>
    </div>
  </Field>
</template>
