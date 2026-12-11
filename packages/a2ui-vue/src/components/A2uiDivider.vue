<script setup lang="ts">
import { computed } from "vue"
import { Separator } from "@ui-sdk/vue/separator"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const orientation = computed<"horizontal" | "vertical">(() =>
  values.value.axis === "vertical" ? "vertical" : "horizontal",
)

/** Separator 是 headless 的；给一条最小可见的线，视觉细节仍归宿主。 */
const lineStyle = computed(() =>
  orientation.value === "vertical"
    ? { borderLeft: "1px solid currentColor", alignSelf: "stretch" }
    : { borderTop: "1px solid currentColor", width: "100%" },
)
</script>

<template>
  <Separator v-bind="attrs" :orientation="orientation" :style="[weightStyle, lineStyle]" />
</template>
