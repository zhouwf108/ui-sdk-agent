<script setup lang="ts">
import { computed } from "vue"
import { Button } from "@ui-sdk/vue/button"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "@ui-sdk-a2ui/vue"

interface Step {
  label?: string
  time?: string
  done?: boolean
}

/**
 * 业务系统里的「物流进度」部件。
 *
 * 协议里没有这个组件，所以它由宿主自己实现：属性来自 catalog 的 schema
 * （`orderNo` 是 `DynamicString`，可以写 `{"@path": ...}`），动作来自 `action` 字段 ——
 * A2UI 会把 `{ event }` / `{ functionCall }` 解析成闭包，点击时走与标准 Button 同一条出站链路。
 */
const props = defineProps<{ node: ComponentNode }>()
const { values, attrs, weightStyle } = useA2uiNode(() => props.node)

const statusText: Record<string, string> = {
  picking: "拣货中",
  inTransit: "运输中",
  outForDelivery: "派送中",
  delivered: "已签收",
}

const orderNo = computed(() => String(values.value.orderNo ?? ""))
const carrier = computed(() => String(values.value.carrier ?? ""))
const status = computed(() => statusText[String(values.value.status ?? "")] ?? "")
const progress = computed(() => {
  const raw = Number(values.value.progress ?? 0)
  if (!Number.isFinite(raw)) return 0
  return Math.min(100, Math.max(0, Math.round(raw)))
})
const steps = computed<Step[]>(() => (Array.isArray(values.value.steps) ? (values.value.steps as Step[]) : []))
const canOpen = computed(() => typeof values.value.action === "function")

function open(): unknown {
  const action = values.value.action
  if (typeof action !== "function") return undefined
  return (action as () => unknown)()
}
</script>

<template>
  <article v-bind="attrs" :style="weightStyle" class="tracker">
    <header class="tracker-head">
      <div>
        <p class="tracker-no">{{ orderNo }}</p>
        <p class="tracker-carrier">{{ carrier }}</p>
      </div>
      <span v-if="status" class="tracker-status">{{ status }}</span>
    </header>

    <div class="tracker-bar" role="img" :aria-label="`已走完 ${progress}%`">
      <span class="tracker-bar-fill" :style="{ width: `${progress}%` }" />
    </div>

    <ol class="tracker-steps">
      <li v-for="(step, index) in steps" :key="index" :class="{ done: step.done }">
        <span class="tracker-dot" aria-hidden="true" />
        <span class="tracker-step-label">{{ step.label }}</span>
        <span v-if="step.time" class="tracker-step-time">{{ step.time }}</span>
      </li>
    </ol>

    <Button v-if="canOpen" type="button" data-variant="ghost" @click="open">查看物流详情</Button>
  </article>
</template>

<style scoped>
.tracker {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fafafa;
}

.tracker-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.tracker-no {
  margin: 0;
  font-weight: 600;
  font-size: 14px;
}

.tracker-carrier {
  margin: 2px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.tracker-status {
  padding: 1px 8px;
  border-radius: 999px;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #047857;
  font-size: 12px;
  white-space: nowrap;
}

.tracker-bar {
  height: 6px;
  border-radius: 999px;
  background: #e5e7eb;
  overflow: hidden;
}

.tracker-bar-fill {
  display: block;
  height: 100%;
  background: #4f46e5;
  transition: width 0.3s ease;
}

.tracker-steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.tracker-steps li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #9ca3af;
}

.tracker-steps li.done {
  color: #111827;
}

.tracker-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d1d5db;
  flex: none;
}

.tracker-steps li.done .tracker-dot {
  background: #4f46e5;
}

.tracker-step-label {
  flex: 1;
}

.tracker-step-time {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
}
</style>
