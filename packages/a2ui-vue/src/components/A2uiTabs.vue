<script setup lang="ts">
import { computed, ref } from "vue"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/vue/tabs"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { isComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { useA2uiNode } from "../reactive"

interface TabEntry {
  /** ui-sdk 用 `value` 配对 tab 与 panel；复用节点 `instanceId`，数据更新重建后仍能对上。 */
  value: string
  title: string
  node: ComponentNode
}

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(() => props.node)

/**
 * `tabs[] = { title, child }`：子节点藏在对象数组里，`child` 已由 web_core 解析成节点。
 * 标题是 `DynamicString`；类型不对时给空串 —— 空标签页仍然可点，不至于整组失效。
 * 同一个子节点挂到两个 tab 上是畸形数据，后出现的那个丢弃（`value` 必须唯一）。
 */
function tabEntries(raw: unknown): TabEntry[] {
  if (!Array.isArray(raw)) return []
  const entries: TabEntry[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const node = record.child
    if (!isComponentNode(node)) continue
    const value = String(node.instanceId)
    if (seen.has(value)) continue
    seen.add(value)
    const title = record.title
    entries.push({
      value,
      title: typeof title === "string" ? title : typeof title === "number" ? String(title) : "",
      node,
    })
  }
  return entries
}

const entries = computed(() => tabEntries(values.value.tabs))

/**
 * 选中项是本地视图状态。
 *
 * 协议里 `Tabs` 只有 `tabs[]`，没有 selected 索引，也不该为此写回 dataModel；
 * 默认第一个可见项，与官方 Lit 参考实现（`activeIndex = 0`）一致。
 * 数据更新后原选中项消失时，同样回到第一项。
 */
const selected = ref<string | null>(null)
const current = computed(() => {
  const chosen = entries.value.find((entry) => entry.value === selected.value)
  return chosen?.value ?? entries.value[0]?.value ?? null
})

function onValueChange(next: unknown) {
  selected.value = typeof next === "string" ? next : null
}
</script>

<template>
  <div v-if="entries.length" v-bind="dataAttrs" :style="weightStyle">
    <Tabs :value="current" @value-change="onValueChange">
      <TabsList v-bind="ariaAttrs">
        <TabsTab v-for="entry in entries" :key="entry.value" :value="entry.value">
          {{ entry.title }}
        </TabsTab>
      </TabsList>
      <TabsPanel v-for="entry in entries" :key="entry.value" :value="entry.value">
        <ComponentHost :node="entry.node" />
      </TabsPanel>
    </Tabs>
  </div>
</template>
