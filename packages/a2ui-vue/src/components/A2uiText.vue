<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { captionStyle } from "../layout"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)
const context = useA2uiContext()

const text = computed(() => {
  const value = values.value.text
  if (value == null) return ""
  return typeof value === "string" ? value : String(value)
})

const variant = computed(() => (values.value.variant === "caption" ? "caption" : "body"))

/** `caption` 是协议里唯一"弱化"语义：字号跟底座小字同档，颜色取次要文字色。 */
const caption = computed(() => (variant.value === "caption" ? captionStyle() : undefined))

/**
 * 宿主文本钩子包成一个稳定的函数式组件。
 *
 * 钩子必须在 `render` 里调用：用 computed 缓存返回值会把同一个 VNode 复用到下一次渲染，
 * 而 Vue 的 VNode 是一次性的。
 */
const renderText = context.renderText
const hostText = renderText
  ? { name: "A2uiHostText", setup: () => () => renderText(text.value) }
  : null
</script>

<template>
  <span v-bind="attrs" :data-variant="variant" :style="[weightStyle, caption]">
    <component :is="hostText" v-if="hostText" />
    <template v-else>{{ text }}</template>
  </span>
</template>
