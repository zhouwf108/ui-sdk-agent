<script setup lang="ts">
import { computed } from "vue"
import type { CSSProperties } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import { stringProp } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const src = computed(() => safeMediaUrl(values.value.url))
const description = computed(() => stringProp(values.value, "description"))
const variant = computed(() => stringProp(values.value, "variant", "mediumFeature"))

const FIT: Record<string, CSSProperties["objectFit"]> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

const imageStyle = computed<CSSProperties>(() => ({
  maxWidth: "100%",
  objectFit: FIT[stringProp(values.value, "fit", "fill")] ?? "fill",
}))
</script>

<template>
  <img
    v-if="src"
    v-bind="attrs"
    :src="src"
    :alt="description"
    :data-a2ui-variant="variant"
    :style="[weightStyle, imageStyle]"
  />
  <span v-else data-a2ui-invalid-media hidden />
</template>
