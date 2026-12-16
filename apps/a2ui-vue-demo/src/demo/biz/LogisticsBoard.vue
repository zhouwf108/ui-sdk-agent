<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { ComponentHost, useA2uiNode } from "@ui-sdk-a2ui/vue"

/**
 * 自定义 catalog 里的容器组件。
 *
 * 它自己不在协议的标准组件表里，所以结构（标题栏、卡片外观）由宿主决定；
 * 子树仍然交给 `ComponentHost` 递归，A2UI 的 `children` 语义保持完整。
 * `ComponentHost` 与 `useA2uiNode` 都是包的公开导出，宿主写自定义组件不需要 hack。
 */
const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle, children } = useA2uiNode(() => props.node)

const title = computed(() => String(values.value.title ?? ""))
</script>

<template>
  <section v-bind="attrs" :style="weightStyle" class="board">
    <header class="board-head">
      <h3>{{ title }}</h3>
      <span class="board-tag">自定义 catalog</span>
    </header>
    <ComponentHost v-for="item in children()" :key="item.id" :node="item" />
  </section>
</template>

<style scoped>
.board {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.board-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.board-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.board-tag {
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid #c7d2fe;
  background: #eef2ff;
  color: #3730a3;
  font-size: 11px;
}
</style>
