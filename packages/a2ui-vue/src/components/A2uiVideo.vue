<script setup lang="ts">
import { computed, ref } from "vue"
import type { A2uiMediaStatus, ComponentNode } from "@ui-sdk-a2ui/core"
import { mediaFallbackStateOf, safeMediaUrl } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { videoStyle } from "../layout"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { values, attrs, weightStyle } = useA2uiNode(() => props.node)
const context = useA2uiContext()

const src = computed(() => safeMediaUrl(values.value.url))
/** 海报帧同样过白名单：agent 可能把 `javascript:` 写进 `posterUrl`。 */
const poster = computed(() => safeMediaUrl(values.value.posterUrl))

/**
 * `<video>` 是 inline 元素：不撑满容器时会比容器窄，还在基线上留一条缝。
 * 这不是审美，是元素默认行为，所以由渲染器统一给（变量可接管）。
 */
const video = videoStyle()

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
  <video
    v-if="src"
    v-show="mediaVisible"
    v-bind="attrs"
    :src="src"
    :poster="poster"
    controls
    preload="metadata"
    playsinline
    :style="[weightStyle, video]"
    @loadedmetadata="status = 'loaded'"
    @error="status = 'error'"
  />
  <component :is="hostFallback" v-if="src && hostFallback && !mediaVisible" />
  <span v-if="!src" data-a2ui-invalid-media hidden />
</template>
