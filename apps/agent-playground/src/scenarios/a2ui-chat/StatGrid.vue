<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "@ui-sdk-a2ui/vue"

/**
 * 自建 catalog 里的指标卡网格。
 *
 * 协议里没有这个组件，所以 agent 能不能用它完全取决于**能力声明**：
 * 渲染器把自己的 catalog 文档塞进 `inlineCatalogs` 发过去，模型才知道
 * `StatGrid` 存在、`items[].tone` 只接受 up/down/flat。
 *
 * 属性来自 `shared/chat-catalog.mjs` 那一份 schema（catalog 与注册表共用）。
 */
interface Item {
  label?: string
  value?: unknown
  delta?: string
  tone?: "up" | "down" | "flat"
}

const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const title = computed(() => String(values.value.title ?? ""))
const columns = computed(() => {
  const raw = Number(values.value.columns ?? 3)
  if (!Number.isFinite(raw)) return 3
  return Math.min(4, Math.max(1, Math.trunc(raw)))
})
const items = computed<Item[]>(() => (Array.isArray(values.value.items) ? (values.value.items as Item[]) : []))
</script>

<template>
  <section v-bind="attrs" :style="[weightStyle, { '--cols': columns }]" class="stat-grid">
    <p v-if="title" class="stat-grid-title">{{ title }}</p>
    <ul class="stat-grid-items">
      <li v-for="(item, index) in items" :key="index" class="stat">
        <p class="stat-label">{{ item.label }}</p>
        <p class="stat-value">{{ item.value }}</p>
        <p v-if="item.delta" class="stat-delta" :data-tone="item.tone ?? 'flat'">{{ item.delta }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.stat-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: linear-gradient(180deg, #fbfbfd, #ffffff);
}

.stat-grid-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.stat-grid-items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: 10px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #eef0f3;
}

.stat-label {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
}

.stat-value {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: #111827;
  font-variant-numeric: tabular-nums;
}

.stat-delta {
  margin: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #6b7280;
}

.stat-delta[data-tone="up"] {
  color: #047857;
}

.stat-delta[data-tone="down"] {
  color: #b91c1c;
}
</style>
