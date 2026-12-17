<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { cardStyle } from "../layout"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { attrs, weightStyle, child } = useA2uiNode(() => props.node)

const content = computed(() => child())

/** 常量：`Card` 的默认内边距与描边，不随 dataModel 变化。 */
const box = cardStyle()
</script>

<template>
  <div v-bind="attrs" :style="[weightStyle, box]">
    <ComponentHost v-if="content" :node="content" />
  </div>
</template>
