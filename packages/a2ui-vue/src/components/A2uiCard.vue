<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { attrs, weightStyle, child } = useA2uiNode(() => props.node)

const content = computed(() => child())
</script>

<template>
  <div v-bind="attrs" :style="weightStyle">
    <ComponentHost v-if="content" :node="content" />
  </div>
</template>
