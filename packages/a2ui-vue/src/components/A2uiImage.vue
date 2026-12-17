<script setup lang="ts">
import { computed, ref } from "vue"
import type { CSSProperties } from "vue"
import type { A2uiMediaStatus, ComponentNode } from "@ui-sdk-a2ui/core"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { imageVariantStyle } from "../layout"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)
const context = useA2uiContext()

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

/** `variant` 是协议字段（icon / avatar / smallFeature / ...），不给尺寸就只有满宽大图。 */
const variantStyle = computed(() => imageVariantStyle(variant.value))

/** 只有加载中和失败会问宿主兜底；`loaded` 之后不再调用钩子。 */
const status = ref<A2uiMediaStatus>("loading")

/** 钩子包成稳定组件：每次渲染重新调用，避免复用同一个 VNode。 */
const renderMediaFallback = context.renderMediaFallback
const fallbackState = computed(() =>
  mediaFallbackStateOf(props.node, values.value, status.value, "mediumFeature"),
)
const hostFallback = renderMediaFallback
  ? {
      name: "A2uiMediaFallback",
      setup: () => () => {
        const state = fallbackState.value
        return state ? renderMediaFallback(state) : null
      },
    }
  : null

/**
 * 钩子接管时把 `<img>` 藏起来，但**不卸载** —— 只有它还在 DOM 里才会触发 `load` / `error`，
 * 卸载了就永远停在 loading 态。
 */
const mediaVisible = computed(() => status.value === "loaded" || !hostFallback)
</script>

<template>
  <img
    v-if="src"
    v-show="mediaVisible"
    v-bind="attrs"
    :src="src"
    :alt="description"
    :data-a2ui-variant="variant"
    :style="[weightStyle, imageStyle, variantStyle]"
    @load="status = 'loaded'"
    @error="status = 'error'"
  />
  <component :is="hostFallback" v-if="src && hostFallback && !mediaVisible" />
  <span v-if="!src" data-a2ui-invalid-media hidden />
</template>
