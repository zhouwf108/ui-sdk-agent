<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { listStyle } from "../layout"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle, children } = useA2uiNode(() => props.node)

const layout = computed(() => ({ ...listStyle(values.value), minWidth: "0" }))
</script>

<template>
  <div v-bind="attrs" :style="[weightStyle, layout]">
    <ComponentHost v-for="child in children()" :key="child.instanceId" :node="child" />
  </div>
</template>
