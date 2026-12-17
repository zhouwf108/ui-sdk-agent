<script setup lang="ts">
import { computed, ref } from "vue"
import type { A2uiMediaStatus, ComponentNode } from "@ui-sdk-a2ui/core"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { captionStyle } from "../layout"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(() => props.node)
const context = useA2uiContext()

const src = computed(() => safeMediaUrl(values.value.url))
const description = computed(() => stringProp(values.value, "description"))

/** 描述是次要文字：跟 `Text` 的 `caption` 同一档，弱化但不抢播放器。 */
const caption = captionStyle()

/** 描述既是可见标题，也是播放器的可访问名；宿主已有 `aria-label` 时不覆盖。 */
const audioAttrs = computed<Record<string, string>>(() => {
  if (ariaAttrs.value["aria-label"] || !description.value) return ariaAttrs.value
  return { ...ariaAttrs.value, "aria-label": description.value }
})

/** 只有加载中和失败会问宿主兜底；`loaded` 之后不再调用钩子。 */
const status = ref<A2uiMediaStatus>("loading")

const renderMediaFallback = context.renderMediaFallback
const fallbackState = computed(() => mediaFallbackStateOf(props.node, values.value, status.value))
const hostFallback = renderMediaFallback
  ? {
      name: "A2uiMediaFallback",
      setup: () => () => {
        const state = fallbackState.value
        return state ? renderMediaFallback(state) : null
      },
    }
  : null

/** 钩子接管时隐藏但不卸载：`loadedmetadata` / `error` 只有挂着的元素才会派发。 */
const mediaVisible = computed(() => status.value === "loaded" || !hostFallback)
</script>

<template>
  <div
    v-if="src"
    v-bind="dataAttrs"
    :style="[weightStyle, { display: 'flex', flexDirection: 'column', gap: '0.25rem' }]"
  >
    <span v-if="description" data-a2ui-audio-description :style="caption">{{ description }}</span>
    <audio
      v-show="mediaVisible"
      v-bind="audioAttrs"
      :src="src"
      controls
      preload="metadata"
      @loadedmetadata="status = 'loaded'"
      @error="status = 'error'"
    />
    <component :is="hostFallback" v-if="hostFallback && !mediaVisible" />
  </div>
  <span v-else data-a2ui-invalid-media hidden />
</template>
