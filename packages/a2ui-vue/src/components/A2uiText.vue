<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const text = computed(() => {
  const value = values.value.text
  if (value == null) return ""
  return typeof value === "string" ? value : String(value)
})

const variant = computed(() => (values.value.variant === "caption" ? "caption" : "body"))
</script>

<template>
  <span v-bind="attrs" :data-variant="variant" :style="weightStyle">{{ text }}</span>
</template>
