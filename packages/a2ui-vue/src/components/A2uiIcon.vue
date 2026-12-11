<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { iconPathOf, isIconName } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { values, attrs, ariaAttrs, weightStyle } = useA2uiNode(() => props.node)

const path = computed(() => iconPathOf(values.value.name))

/** agent 直传的 `svgPath` 是填充式路径；内置表统一是描边，两者不能混用同一套属性。 */
const custom = computed(() => !isIconName(values.value.name) && path.value !== undefined)

/** 有可访问名时是 `img`，否则按装饰性图标对 AT 隐藏。 */
const labelled = computed(() => typeof ariaAttrs.value["aria-label"] === "string")
</script>

<template>
  <svg
    v-if="path"
    v-bind="attrs"
    viewBox="0 0 24 24"
    :role="labelled ? 'img' : undefined"
    :aria-hidden="labelled ? undefined : 'true'"
    focusable="false"
    :fill="custom ? 'currentColor' : 'none'"
    :stroke="custom ? undefined : 'currentColor'"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    width="1em"
    height="1em"
    :style="[weightStyle, { flexShrink: 0 }]"
  >
    <path :d="path" />
  </svg>
  <span v-else data-a2ui-invalid-icon hidden />
</template>
