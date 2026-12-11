<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { MAX_RENDER_DEPTH } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "./context"
import { provideA2uiDepth, useA2uiDepth } from "./reactive"

const props = defineProps<{ node: ComponentNode }>()

const context = useA2uiContext()
const depth = useA2uiDepth()
provideA2uiDepth(depth + 1)

const definition = computed(() => context.registry.get(props.node.type))
const tooDeep = computed(() => depth >= MAX_RENDER_DEPTH)
const renderable = computed(() => props.node.state === "resolved" && !!definition.value && !tooDeep.value)
</script>

<template>
  <component :is="definition?.component" v-if="renderable" :node="node" />
  <span v-else-if="node.state === 'unknown-type'" data-a2ui-unknown :data-a2ui-type="node.type" hidden />
  <span v-else-if="tooDeep" data-a2ui-too-deep hidden />
  <!-- pending / cyclic / 未知类型：保持占位，不打断兄弟节点 -->
</template>
