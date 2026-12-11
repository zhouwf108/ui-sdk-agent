<script setup lang="ts">
import { onScopeDispose } from "vue"
import type { A2uiAction } from "@ui-sdk-a2ui/core"
import ComponentHost from "./ComponentHost.vue"
import { useA2uiContext } from "./context"
import { useSurfaceRoot } from "./reactive"

const props = defineProps<{ surfaceId: string }>()
const emit = defineEmits<{ action: [action: A2uiAction] }>()

const context = useA2uiContext()
const root = useSurfaceRoot(() => props.surfaceId)

const unsubscribeActions = context.store.subscribeActions((action) => {
  if (action.surfaceId === props.surfaceId) emit("action", action)
})
onScopeDispose(unsubscribeActions)
</script>

<template>
  <div data-a2ui-surface :data-surface-id="surfaceId">
    <ComponentHost v-if="root" :node="root" />
    <slot v-else name="placeholder" />
  </div>
</template>
