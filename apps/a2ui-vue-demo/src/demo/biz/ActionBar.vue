<script setup lang="ts">
import { computed } from "vue"
import { Button } from "@ui-sdk/vue/button"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "@ui-sdk-a2ui/vue"

/**
 * 语义组件之三：操作条（次按钮 + 主按钮，右对齐，固定 8px）。
 *
 * 三个理由不把它留在协议里拼 `Row(justify: "end", children: [Button, Button])`：
 *
 * 1. 按钮组的间距（8px）和并排字段的间距（12px）不是一个值，`--a2ui-row-gap` 只能二选一，
 *    想分开得写 `:has()` 特例；
 * 2. "次按钮在左、主按钮在右"是构图，不是数据 —— 让模型每次自己拼顺序、自己记得给主按钮
 *    上 `variant: "primary"`，是最容易漂的地方；
 * 3. 两个 `Action` 都声明在本组件的顶层属性上，A2UI 会把它们解析成闭包，点击时走与标准
 *    `Button` 完全相同的出站链路（和 `ShipmentTracker` 里那个按钮一样）。
 *
 * 按钮本体仍然用 `@ui-sdk/vue` 的 `Button`：渲染器不重画部件，只负责构图。
 */
const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const start = computed(() => values.value.align === "start")
const primaryLabel = computed(() =>
  values.value.primaryLabel == null ? "" : String(values.value.primaryLabel),
)
const secondaryLabel = computed(() =>
  values.value.secondaryLabel == null ? "" : String(values.value.secondaryLabel),
)

function run(key: "primaryAction" | "secondaryAction"): unknown {
  const action = values.value[key]
  return typeof action === "function" ? (action as () => unknown)() : undefined
}
</script>

<template>
  <div v-bind="attrs" :style="weightStyle" class="action-bar" :data-align="start ? 'start' : 'end'">
    <Button
      v-if="secondaryLabel"
      type="button"
      data-variant="ghost"
      @click="run('secondaryAction')"
    >
      {{ secondaryLabel }}
    </Button>
    <Button v-if="primaryLabel" type="button" data-variant="solid" @click="run('primaryAction')">
      {{ primaryLabel }}
    </Button>
  </div>
</template>

<style scoped>
.action-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px; /* 按钮之间固定 8px，不读 --a2ui-row-gap */
  flex-wrap: wrap;
}

.action-bar[data-align="start"] {
  justify-content: flex-start;
}
</style>
