<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const src = computed(() => safeMediaUrl(values.value.url))
/** 海报帧同样过白名单：agent 可能把 `javascript:` 写进 `posterUrl`。 */
const poster = computed(() => safeMediaUrl(values.value.posterUrl))
</script>

<template>
  <video
    v-if="src"
    v-bind="attrs"
    :src="src"
    :poster="poster"
    controls
    preload="metadata"
    playsinline
    :style="[weightStyle, { maxWidth: '100%' }]"
  />
  <span v-else data-a2ui-invalid-media hidden />
</template>
