<script setup lang="ts">
import { computed } from "vue"
import { Button } from "@ui-sdk/vue/button"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "@ui-sdk-a2ui/vue"

/**
 * 自建 catalog 里的快捷选项。
 *
 * 两个 A2UI 语义都演示到了：
 * - `value` 是 `DynamicString`，写成 `{"@path": "/intent"}` 才能写回数据模型；
 * - `action` 由 web_core 解析成闭包，**调用时才读数据模型**，所以先 `set()` 再 `action()`
 *   能把刚点的值带进 action.context。
 */
interface Option {
  label?: string
  value?: string
}

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle, set } = useA2uiNode(() => props.node)

const label = computed(() => String(values.value.label ?? ""))
const current = computed(() => String(values.value.value ?? ""))
const options = computed<Option[]>(() =>
  Array.isArray(values.value.options) ? (values.value.options as Option[]) : [],
)

async function pick(value: string): Promise<void> {
  if (!value) return
  set("value", value)
  const action = values.value.action
  if (typeof action === "function") await (action as () => unknown)()
}
</script>

<template>
  <div v-bind="attrs" :style="weightStyle" class="chips" role="group" :aria-label="label || '快捷选项'">
    <p v-if="label" class="chips-label">{{ label }}</p>
    <div class="chips-row">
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
  </div>
</template>

<style scoped>
.chips {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chips-label {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.chips-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
