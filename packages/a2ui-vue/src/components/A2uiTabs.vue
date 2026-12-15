<script setup lang="ts">
import { computed, ref } from "vue"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/vue/tabs"
import { tabEntriesOf, type ComponentNode } from "@ui-sdk-a2ui/core"
import ComponentHost from "../ComponentHost.vue"
import { useA2uiNode } from "../reactive"

const props = defineProps<{ node: ComponentNode }>()

const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(() => props.node)

const entries = computed(() => tabEntriesOf(values.value.tabs))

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
