<script setup lang="ts">
import type { AgentStep, ObservedChange } from "@ui-sdk/vue/agent"
import { Button } from "@ui-sdk/vue/button"
import { Field, FieldLabel } from "@ui-sdk/vue/field"
import { Input } from "@ui-sdk/vue/input"
import { computed, onMounted, onUnmounted, ref } from "vue"
import { agent, withPersonPresent } from "@/agent"
import { roleLabel, roleOptions } from "@/data/store"
import type { Role } from "@/data/users"
import { COMMAND_HELP, parseCommand, type ParsedCommand } from "@/lib/agent-commands"

/** 桥可以注入，测试里传自己的实例；默认用应用里的单例。 */
const props = defineProps<{ bridge?: typeof agent }>()

const bridge = computed(() => props.bridge ?? agent)

const HISTORY_LIMIT = 8
const CHANGE_LIMIT = 20

type PanelResult = { tone: "ok" | "error" | "info"; title: string; detail: string[] }
type ActResult = Awaited<ReturnType<typeof agent.act>>

const open = ref(false)
const command = ref("")
const running = ref(false)
const result = ref<PanelResult | null>(null)
const history = ref<string[]>([])
const changes = ref<ObservedChange[]>([])

function roleOption(role: Role | "all"): string {
  return role === "all" ? "全部角色" : roleLabel(role)
}

/** `add` 在同一个 act 里跑完：开弹窗 → 填三个字段 → 提交。 */
function stepsFor(parsed: ParsedCommand): AgentStep[] {
  switch (parsed.kind) {
    case "filter":
      return [{ ref: "角色筛选", action: "setValue", args: [roleOption(parsed.role)] }]
    case "focus":
      return [{ ref: "用户列表", action: "focusCell", args: [{ row: parsed.row, col: parsed.col }] }]
    case "add":
      return [
        { ref: "新增用户", action: "press" },
        { ref: "姓名", action: "setValue", args: [parsed.name] },
        { ref: "邮箱", action: "setValue", args: [parsed.email] },
        { ref: "用户角色", action: "setValue", args: [roleOption(parsed.role)] },
        { ref: "创建用户", action: "press" },
      ]
    default:
      return []
  }
}

function describeSteps(res: ActResult): string[] {
  const lines = res.steps.flatMap((step) =>
    (step.changes ?? []).map(
      (change) =>
        `${change.label ?? change.component} · ${change.key} → ${String(change.value)}`,
    ),
  )
  return lines.length ? lines : ["没有任何改动"]
}

async function run() {
  const input = command.value.trim()
  if (!input || running.value) return

  history.value = [input, ...history.value].slice(0, HISTORY_LIMIT)
  const parsed = parseCommand(input, roleOptions.value)

  if (parsed.kind === "help") {
    result.value = { tone: "info", title: "用法", detail: [...COMMAND_HELP] }
    return
  }

  if (parsed.kind === "invalid") {
    result.value = { tone: "error", title: "无法执行", detail: [parsed.message] }
    return
  }

  if (parsed.kind === "unknown") {
    result.value = {
      tone: "error",
      title: "无法识别",
      detail: [`无法识别这条命令：${parsed.input}。输入 帮助 查看用法。`],
    }
    return
  }

  running.value = true
  try {
    // 面板里的命令是本人敲的，不再弹确认；无人值守的调用方仍走 allow 的确认
    const res = await withPersonPresent(() => bridge.value.act({ steps: stepsFor(parsed) }))
    result.value = res.ok
      ? { tone: "ok", title: "已执行", detail: describeSteps(res) }
      : { tone: "error", title: "执行失败", detail: [res.error?.message ?? "未知错误"] }
  } catch (error) {
    result.value = {
      tone: "error",
      title: "执行失败",
      detail: [error instanceof Error ? error.message : String(error)],
    }
  } finally {
    running.value = false
  }
}

/** 人在页面上留下的改动；agent 自己触发的回环不展示。 */
function describeChange(change: ObservedChange): string {
  return `${change.label ?? change.component} · ${change.key} → ${String(change.value)}（${change.source}）`
}

let stop: (() => void) | undefined

onMounted(() => {
  stop = bridge.value.subscribe((change) => {
    if (change.source === "agent") return
    changes.value = [change, ...changes.value].slice(0, CHANGE_LIMIT)
  })
})

onUnmounted(() => {
  stop?.()
  stop = undefined
})
</script>

<template>
  <aside aria-label="Agent 调试面板" data-agent-hidden>
    <button
      v-if="!open"
      type="button"
      class="fixed right-4 bottom-4 z-50 rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 shadow-lg hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
      @click="open = true"
    >
      Agent（DEV）
    </button>

    <section
      v-else
      class="fixed right-4 bottom-4 z-50 max-h-[75vh] w-[22rem] overflow-auto rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900 shadow-lg"
    >
      <header class="flex items-start justify-between gap-3">
        <div class="flex flex-col gap-0.5">
          <h2 class="text-sm font-semibold tracking-tight">Agent 调试面板</h2>
          <p class="text-xs text-neutral-500">中文命令 → agent 桥 → 页面</p>
        </div>
        <button
          type="button"
          aria-label="关闭面板"
          class="-mt-1 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          @click="open = false"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            class="size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
          >
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke-linecap="round" />
          </svg>
        </button>
      </header>

      <form class="mt-4 flex items-end gap-2" @submit.prevent="run">
        <Field name="agent-command" class="min-w-0 flex-1">
          <FieldLabel>命令</FieldLabel>
          <Input
            v-model:value="command"
            autocomplete="off"
            placeholder="例如 筛 编辑"
            class="mt-1 h-9 rounded-md border-neutral-300 text-sm"
          />
        </Field>
        <Button
          type="submit"
          :disabled="running"
          class="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        >
          运行
        </Button>
      </form>

      <div
        class="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2"
        role="status"
        aria-live="polite"
      >
        <template v-if="result">
          <p
            class="text-xs font-medium"
            :class="
              result.tone === 'ok'
                ? 'text-emerald-700'
                : result.tone === 'error'
                  ? 'text-rose-700'
                  : 'text-neutral-700'
            "
          >
            {{ result.title }}
          </p>
          <ul class="mt-1 space-y-0.5">
            <li
              v-for="(line, index) in result.detail"
              :key="index"
              class="text-xs break-words text-neutral-600"
            >
              {{ line }}
            </li>
          </ul>
        </template>
        <p v-else class="text-xs text-neutral-400">输入命令后按 Enter 或点「运行」</p>
      </div>

      <section class="mt-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-xs font-medium tracking-wide text-neutral-500 uppercase">最近命令</h3>
          <button
            v-if="history.length"
            type="button"
            aria-label="清空命令历史"
            class="text-xs text-neutral-500 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
            @click="history = []"
          >
            清空
          </button>
        </div>
        <ol v-if="history.length" class="mt-1 space-y-0.5">
          <li
            v-for="(item, index) in history"
            :key="index"
            class="truncate rounded bg-neutral-50 px-2 py-1 font-mono text-[0.6875rem] text-neutral-600"
          >
            {{ item }}
          </li>
        </ol>
        <p v-else class="mt-1 text-xs text-neutral-400">暂无</p>
      </section>

      <section class="mt-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-xs font-medium tracking-wide text-neutral-500 uppercase">
            页面变化（来自人）
          </h3>
          <button
            v-if="changes.length"
            type="button"
            aria-label="清空页面变化"
            class="text-xs text-neutral-500 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
            @click="changes = []"
          >
            清空
          </button>
        </div>
        <div role="log" aria-label="页面变化（来自人）" class="mt-1">
          <p v-if="!changes.length" class="text-xs text-neutral-400">暂无</p>
          <ol v-else class="space-y-0.5">
            <li
              v-for="(change, index) in changes"
              :key="index"
              class="truncate text-xs text-neutral-600"
            >
              {{ describeChange(change) }}
            </li>
          </ol>
        </div>
      </section>
    </section>
  </aside>
</template>
