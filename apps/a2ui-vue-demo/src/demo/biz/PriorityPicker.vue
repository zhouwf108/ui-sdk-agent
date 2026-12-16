<script setup lang="ts">
import { computed } from "vue"
import { Button } from "@ui-sdk/vue/button"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "@ui-sdk-a2ui/vue"

interface Option {
  label?: string
  value?: string
}

/**
 * 会写回 dataModel 的自定义组件。
 *
 * `value` 在 schema 里是 `DynamicString`，所以 agent 既可能写字面量、也可能写 `{"@path": "/priority"}`。
 * 只有后一种能写回 —— `set()` 对字面量返回 `false`，不会悄悄改一个不存在的绑定点。
 */
const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle, set } = useA2uiNode(() => props.node)

const label = computed(() => String(values.value.label ?? ""))
const current = computed(() => String(values.value.value ?? ""))
const options = computed<Option[]>(() =>
  Array.isArray(values.value.options) ? (values.value.options as Option[]) : [],
)

function pick(value: string): void {
  if (!value) return
  set("value", value)
}
</script>

<template>
  <div v-bind="attrs" :style="weightStyle" class="picker" role="group" :aria-label="label">
    <p class="picker-label">{{ label }}</p>
    <div class="picker-options">
      <Button
        v-for="option in options"
        :key="option.value"
        type="button"
        :data-variant="current === option.value ? 'solid' : 'ghost'"
        :aria-pressed="current === option.value"
        @click="pick(String(option.value ?? ''))"
      >
        {{ option.label }}
      </Button>
    </div>
    <p class="picker-value">
      dataModel 当前值：<code>{{ current || "（空）" }}</code>
    </p>
  </div>
</template>

<style scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.picker-label {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.picker-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.picker-value {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
}
</style>
