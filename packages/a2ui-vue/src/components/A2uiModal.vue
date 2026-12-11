<script setup lang="ts">
import { computed, ref } from "vue"
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from "@ui-sdk/vue/dialog"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { dataAttrs, ariaAttrs, weightStyle, child } = useA2uiNode(() => props.node)

const trigger = computed(() => child("trigger"))
const content = computed(() => child("content"))

/**
 * 打开状态是本地视图状态：协议里 `Modal` 只有 `trigger` / `content`，没有 `open`，
 * 也不该为此往 dataModel 里塞字段。关闭交给 `Dialog` 自己的 Escape / 背景点击 / 关闭按钮。
 */
const open = ref(false)

/**
 * 点 `trigger` 子树的任何位置都算打开。
 *
 * 协议只写「与 trigger 交互（例如一个按钮）」，不保证 agent 一定用可点击部件；
 * 因此不在外层再造一个 `role="button"`，避免出现两个嵌套的按钮语义 ——
 * 真正可聚焦、可回车激活的仍是里面那个 A2UI 部件。
 */
function onTriggerClick() {
  open.value = true
}

function onOpenChange(next: boolean) {
  open.value = next
}
</script>

<template>
  <Dialog :open="open" @open-change="onOpenChange">
    <span v-bind="dataAttrs" :style="weightStyle" data-a2ui-part="trigger" @click="onTriggerClick">
      <ComponentHost v-if="trigger" :node="trigger" />
    </span>

    <DialogBackdrop />
    <DialogContent v-bind="ariaAttrs">
      <DialogClose aria-label="Close" data-a2ui-part="close">
        <span aria-hidden="true">&times;</span>
      </DialogClose>
      <ComponentHost v-if="content" :node="content" />
    </DialogContent>
  </Dialog>
</template>
