<script setup lang="ts">
import { ref } from "vue"
import { trace, traceClear } from "./trace"
import type { TraceEntry } from "./trace"

/**
 * 运行记录面板：所有出站/入站都在这里。
 *
 * 这是"试验台"的核心价值 —— 一次对话到底发了几次请求、prompt 多大、走了哪个模型、
 * 服务端回了什么，全在这一列里，不用开 devtools。
 */
const open = ref<number | null>(null)

function toggle(entry: TraceEntry): void {
  open.value = open.value === entry.id ? null : entry.id
}

function time(at: number): string {
  const date = new Date(at)
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(
    date.getSeconds(),
  ).padStart(2, "0")}`
}

function pretty(payload: unknown): string {
  try {
    const text = JSON.stringify(payload, null, 2)
    return text.length > 4000 ? `${text.slice(0, 4000)}\n…（已截断）` : text
  } catch {
    return String(payload)
  }
}
</script>

<template>
  <section class="trace">
    <header class="trace-head">
      <h3>运行记录 <span class="count">{{ trace.length }}</span></h3>
      <button type="button" class="ghost" @click="traceClear">清空</button>
    </header>

    <p v-if="trace.length === 0" class="muted">
      还没有请求。发一句话，这里会出现 chat（模型生成）与 action / agent-function（界面回传）。
    </p>

    <ul v-else class="trace-list">
      <li v-for="entry in trace" :key="entry.id" :data-status="entry.status">
        <button type="button" class="row" @click="toggle(entry)">
          <span class="dot" />
          <span class="kind">{{ entry.kind }}</span>
          <span class="label">{{ entry.label }}</span>
          <span class="duration">{{ entry.durationMs === undefined ? "…" : `${entry.durationMs}ms` }}</span>
        </button>
        <p class="summary">{{ entry.summary }}</p>
        <div v-if="open === entry.id" class="payload">
          <p class="time">{{ time(entry.at) }}</p>
          <pre v-if="entry.payload !== undefined">{{ pretty(entry.payload) }}</pre>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.trace {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.trace-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.trace-head h3 {
  margin: 0;
  font-size: 13px;
  color: #374151;
}

.count {
  color: #9ca3af;
  font-weight: 400;
}

.ghost {
  border: none;
  background: none;
  color: #6b7280;
  font-size: 12px;
  cursor: pointer;
  padding: 2px 4px;
}

.muted {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #9ca3af;
}

.trace-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.trace-list li {
  border: 1px solid #eef0f3;
  border-radius: 8px;
  padding: 6px 8px;
  background: #fff;
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  text-align: left;
  font-size: 12px;
  color: #374151;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #f59e0b;
  flex: none;
}

li[data-status="ok"] .dot {
  background: #10b981;
}

li[data-status="error"] .dot {
  background: #ef4444;
}

.kind {
  font-size: 11px;
  color: #6b7280;
  background: #f3f4f6;
  border-radius: 4px;
  padding: 1px 5px;
  flex: none;
}

.label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.duration {
  flex: none;
  color: #9ca3af;
  font-variant-numeric: tabular-nums;
}

.summary {
  margin: 3px 0 0;
  font-size: 11px;
  color: #9ca3af;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.payload {
  margin-top: 6px;
  border-top: 1px dashed #eef0f3;
  padding-top: 6px;
}

.time {
  margin: 0 0 4px;
  font-size: 11px;
  color: #9ca3af;
}

pre {
  margin: 0;
  max-height: 220px;
  overflow: auto;
  font-size: 11px;
  line-height: 1.5;
  background: #f9fafb;
  border-radius: 6px;
  padding: 8px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
