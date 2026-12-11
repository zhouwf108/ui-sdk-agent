<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import { stringProp } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(() => props.node)

const src = computed(() => safeMediaUrl(values.value.url))
const description = computed(() => stringProp(values.value, "description"))

/** 描述既是可见标题，也是播放器的可访问名；宿主已有 `aria-label` 时不覆盖。 */
const audioAttrs = computed<Record<string, string>>(() => {
  if (ariaAttrs.value["aria-label"] || !description.value) return ariaAttrs.value
  return { ...ariaAttrs.value, "aria-label": description.value }
})
</script>

<template>
  <div
    v-if="src"
    v-bind="dataAttrs"
    :style="[weightStyle, { display: 'flex', flexDirection: 'column', gap: '0.25rem' }]"
  >
    <span v-if="description" data-a2ui-audio-description>{{ description }}</span>
    <audio v-bind="audioAttrs" :src="src" controls preload="metadata" />
  </div>
  <span v-else data-a2ui-invalid-media hidden />
</template>
