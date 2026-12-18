<script setup lang="ts">
import { computed } from "vue"
import { Field, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { Input } from "@ui-sdk/vue/input"
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/vue/number-input"
import { PasswordInput, PasswordInputControl } from "@ui-sdk/vue/password-input"
import { Textarea } from "@ui-sdk/vue/textarea"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { errorSlotStyle, invalidFieldStyle } from "../layout"

const VARIANTS = ["shortText", "longText", "number", "obscured"] as const
type Variant = (typeof VARIANTS)[number]

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(() => props.node)

/** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
const errorSlot = errorSlotStyle()

const variant = computed<Variant>(() => enumProp(values.value, "variant", VARIANTS, "shortText"))
const label = computed(() => stringProp(values.value, "label"))
const placeholder = computed(() => stringProp(values.value, "placeholder"))
const text = computed(() => asText(values.value.value))

/** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
const invalid = computed(() => invalidOf(valid.value))
const invalidStyle = computed(() => invalidFieldStyle(invalid.value))

/** `variant: "number"` 的 `value` 在协议里仍是字符串；这里只做边界转换，dataModel 保持字符串。 */
const numeric = computed<number | null>(() => {
  const raw = text.value.trim()
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
})

const onText = writeBack(set, "value", asText)
const onNumber = writeBack(set, "value", (next) => (next == null ? "" : String(next)))
</script>

<template>
  <Field
    v-bind="dataAttrs"
    :data-a2ui-variant="variant"
    :invalid="invalid"
    :style="weightStyle"
  >
    <FieldLabel v-if="label">{{ label }}</FieldLabel>

    <Textarea
      v-if="variant === 'longText'"
      v-bind="ariaAttrs"
      :value="text"
      :placeholder="placeholder"
      @value-change="onText"
    />
    <NumberInput v-else-if="variant === 'number'" :value="numeric" @value-change="onNumber">
      <NumberInputGroup v-bind="ariaAttrs">
        <NumberInputControl :placeholder="placeholder" :style="invalidStyle" />
      </NumberInputGroup>
    </NumberInput>
    <PasswordInput
      v-else-if="variant === 'obscured'"
      :value="text"
      auto-complete="off"
      :style="invalidStyle"
      @value-change="onText"
    >
      <!-- 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。 -->
      <PasswordInputControl v-bind="ariaAttrs" :placeholder="placeholder" data-agent-secret />
    </PasswordInput>
    <Input
      v-else
      v-bind="ariaAttrs"
      :value="text"
      :placeholder="placeholder"
      @value-change="onText"
    />

    <div :style="errorSlot">
      <FieldError v-if="errors.length">{{ errors[0] }}</FieldError>
    </div>
  </Field>
</template>
