<script setup lang="ts">
import { computed } from "vue"
import { Button } from "@ui-sdk/vue/button"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle, child } = useA2uiNode(() => props.node)

const label = computed(() => child())
const variant = computed(() => String(values.value.variant ?? "default"))

/** A2UI 的三个 variant → web.css 认识的 data-variant；默认样式不加标记。 */
const variantAttrs = computed<Record<string, string>>(() => {
  const out: Record<string, string> = { "data-a2ui-variant": variant.value }
  if (variant.value === "primary") out["data-variant"] = "solid"
  else if (variant.value === "borderless") out["data-variant"] = "ghost"
  return out
})

/** 一个 v-bind 对象：Vue 不允许模板里出现两个 `v-bind`。 */
const buttonAttrs = computed<Record<string, string>>(() => ({ ...attrs.value, ...variantAttrs.value }))

/**
 * 直接把动作闭包的 Promise 交回给 Button：
 * 远程函数调用期间按钮自动进入 pending，不用自己维护 loading。
 */
function handleClick() {
  const action = values.value.action
  if (typeof action !== "function") return
  return (action as () => unknown)()
}
</script>

<template>
  <Button v-bind="buttonAttrs" :style="weightStyle" @click="handleClick">
    <!--
      按钮的前景色由部件决定（primary 是深底浅字），标签必须跟着走：
      文字/图标默认继承颜色，宿主不需要为「按钮里的文字」再写一遍选择器。
      `display: contents` 保证这层包装不改变原有布局（不新增一个 flex item）。
    -->
    <span v-if="label" data-a2ui-part="label" style="display: contents; color: inherit">
      <ComponentHost :node="label" />
    </span>
  </Button>
</template>
