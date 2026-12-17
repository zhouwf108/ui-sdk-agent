<script setup lang="ts">
import { computed } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { ComponentHost, useA2uiNode } from "@ui-sdk-a2ui/vue"

/**
 * 语义组件之二：表单分组（标题 + 一组字段）。
 *
 * "表单列间隙"在协议里只有一个 `--a2ui-column-gap`：所有字段都挂在同一层 `Column` 上，
 * 组与组之间想松、组内字段之间想紧，一个变量办不到。收进 `FormSection` 之后就分成两级：
 * 组内间距是组件内部的 `gap`，组与组之间的间距是组件本身的 `margin` / 外层 `Column` 的 gap。
 *
 * 字段仍然是 catalog 里的组件，子树照样交给 `ComponentHost` 递归。
 */
const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle, children } = useA2uiNode(() => props.node)

const title = computed(() => String(values.value.title ?? ""))
const description = computed(() =>
  values.value.description == null ? "" : String(values.value.description),
)
</script>

<template>
  <section v-bind="attrs" :style="weightStyle" class="form-section">
    <header class="form-section-head">
      <h4>{{ title }}</h4>
      <p v-if="description">{{ description }}</p>
    </header>
    <div class="form-section-body">
      <ComponentHost v-for="item in children()" :key="item.id" :node="item" />
    </div>
  </section>
</template>

<style scoped>
.form-section {
  display: flex;
  flex-direction: column;
  gap: 12px; /* 标题与字段区之间 */
  padding: 12px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
}

.form-section-head h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.form-section-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.form-section-body {
  display: flex;
  flex-direction: column;
  gap: 10px; /* 组内字段之间：比全局 --a2ui-column-gap 更紧 */
}
</style>
