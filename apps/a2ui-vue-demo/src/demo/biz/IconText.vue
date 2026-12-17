<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { iconPathOf } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "@ui-sdk-a2ui/vue"

/**
 * 语义组件之一：图标 + 文字，固定 6px 间距。
 *
 * 同样的构图用协议拼要写成 `Row(children: [Icon, Text])`，而 `Row` 的间距只有一个
 * `--a2ui-row-gap`：图标和文字之间想要 6px、并排字段之间想要 12px，两者就会打架。
 * 做成组件之后间距属于组件本身，`Row` / `Column` 的默认值退回"只保证不贴死"。
 *
 * `icon` 与 `text` 都是 `DynamicString`：图标名和文案都能绑 dataModel。
 */
const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const path = computed(() => iconPathOf(values.value.icon))
const text = computed(() => (values.value.text == null ? "" : String(values.value.text)))
const muted = computed(() => values.value.muted === true)
</script>

<template>
  <p v-bind="attrs" :style="weightStyle" class="icon-text" :data-muted="muted || undefined">
    <svg
      v-if="path"
      class="icon-text-mark"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path :d="path" />
    </svg>
    <span>{{ text }}</span>
  </p>
</template>

<style scoped>
.icon-text {
  display: flex;
  align-items: center;
  gap: 6px; /* 组件自带的间距：不读 --a2ui-row-gap */
  margin: 0;
  min-width: 0;
}

.icon-text-mark {
  width: 1em;
  height: 1em;
  flex: none;
  color: #4f46e5;
}

.icon-text[data-muted] {
  color: #6b7280;
}

.icon-text[data-muted] .icon-text-mark {
  color: inherit;
}
</style>
