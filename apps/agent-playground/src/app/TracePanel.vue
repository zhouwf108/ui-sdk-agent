<script setup lang="ts">
import { ref } from "vue"
import { Button } from "@ui-sdk/vue/button"
import { trace, traceClear } from "./trace"
import type { TraceEntry } from "./trace"

/**
 * 运行记录面板：所有出站/入站都在这里。
 *
 * 这是"试验台"的核心价值 —— 一次对话到底发了几次请求、prompt 多大、走了哪个模型、
 * 服务端回了什么，全在这一列里，不用开 devtools。
 *
 * 每一行都是 `@ui-sdk/vue` 的 Button，不是手写的 div：后面接 driver 时，agent 展开一条记录、
 * 清空面板都走真实控件，`createAgent().snapshot()` 里看得见。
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
  <section class="flex flex-col gap-2.5">
    <header class="flex items-center justify-between">
      <h3 class="m-0 text-[13px] font-semibold text-slate-700">
        运行记录 <span class="font-normal text-slate-400">{{ trace.length }}</span>
      </h3>
      <Button
        class="h-auto rounded-lg border-0 bg-transparent px-1.5 py-0.5 text-xs font-normal text-slate-500 hover:bg-slate-50"
        @click="traceClear"
      >
        清空
      </Button>
    </header>

    <p v-if="trace.length === 0" class="m-0 text-xs leading-6 text-slate-400">
      还没有请求。发一句话，这里会出现 chat（模型生成）与 action / agent-function（界面回传）。
    </p>

    <ul v-else class="m-0 flex list-none flex-col gap-1.5 p-0">
      <li
        v-for="entry in trace"
        :key="entry.id"
        class="group rounded-lg border border-slate-200 bg-white px-2 py-1.5"
        :data-status="entry.status"
      >
        <Button
          class="flex h-auto w-full items-center justify-start gap-1.5 rounded-none border-0 bg-transparent px-0 py-0 text-left text-xs font-normal text-slate-700 hover:bg-transparent"
          @click="toggle(entry)"
        >
          <span
            class="size-1.5 flex-none rounded-full bg-amber-500 group-data-[status=ok]:bg-emerald-500 group-data-[status=error]:bg-red-500"
          />
          <span class="flex-none rounded bg-slate-100 px-1.5 py-px text-[11px] text-slate-500">{{ entry.kind }}</span>
          <span class="flex-1 truncate">{{ entry.label }}</span>
          <span class="flex-none tabular-nums text-slate-400">{{ entry.durationMs === undefined ? "…" : `${entry.durationMs}ms` }}</span>
        </Button>
        <p class="mb-0 mt-[3px] truncate text-[11px] text-slate-400">{{ entry.summary }}</p>
        <div v-if="open === entry.id" class="mt-1.5 border-t border-dashed border-slate-200 pt-1.5">
          <p class="m-0 mb-1 text-[11px] text-slate-400">{{ time(entry.at) }}</p>
          <pre
            v-if="entry.payload !== undefined"
            class="m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-all rounded-md bg-slate-50 p-2 text-[11px] leading-normal"
          >{{ pretty(entry.payload) }}</pre>
        </div>
      </li>
    </ul>
  </section>
</template>
