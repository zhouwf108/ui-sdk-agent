<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { A2uiSurface } from "@ui-sdk-a2ui/vue"
import { Button } from "@ui-sdk/vue/button"
import { Textarea } from "@ui-sdk/vue/textarea"
import { useTypewriter } from "../../app/typewriter"
import type { TypingTail } from "../../app/typewriter"
import { GREETING, busy, sendMessage, turns } from "./chat"
import type { Turn } from "./chat"

const draft = ref("")
const scroller = ref<HTMLElement | null>(null)

const suggestions = ["帮我做个差旅报销单", "我要请假三天", "看看本周经营数据"]

/**
 * 打字机盯的那一段：本轮里最后一块文字。
 *
 * 只有"正在生成 + 最后一块是文字"才逐字显示；界面消息之前的文字、以及已完成的轮次一律整段，
 * 因为那些内容早就到齐了，再慢慢打只会拖慢阅读。
 */
const typingTail = computed<TypingTail | null>(() => {
  const last = turns[turns.length - 1]
  if (!last || last.status !== "streaming") return null
  const index = last.blocks.length - 1
  const block = last.blocks[index]
  if (block?.type !== "text") return null
  return { key: `${last.id}#${index}`, turnId: last.id, length: block.text.length }
})

const typing = useTypewriter(() => typingTail.value)

/** 最后一条 assistant 的文本长度：流式追加时靠它触发滚动。 */
const streamingLength = computed(() => {
  const last = turns[turns.length - 1]
  if (!last) return 0
  const text = last.blocks.find((block) => block.type === "text")
  return text?.type === "text" ? text.text.length : 0
})

/**
 * 走动的时钟，只在本轮生成期间开着。
 *
 * 用途是把"模型首个字还没来"的那几秒（catalog prompt 有 40 多 KB，首字常要 5–10 秒）
 * 显示成一个在涨的数字，否则界面只有三个点，分不清是慢还是断了。
 * 生成结束后停掉，避免空转重渲染整列消息。
 */
const now = ref(Date.now())
let ticker: ReturnType<typeof setInterval> | undefined
let frame = 0
let lastFrameAt = 0

function pump(timestamp: number): void {
  frame = requestAnimationFrame(pump)
  // 首帧没有上一帧，按 16ms 估一个，免得一次吐一大段。
  const dt = lastFrameAt ? timestamp - lastFrameAt : 16
  lastFrameAt = timestamp
  typing.advance(dt)
}

function startLoops(): void {
  now.value = Date.now()
  ticker ??= setInterval(() => (now.value = Date.now()), 200)
  if (typeof requestAnimationFrame === "function") {
    lastFrameAt = 0
    frame = requestAnimationFrame(pump)
  }
}

function stopLoops(): void {
  if (ticker) clearInterval(ticker)
  ticker = undefined
  if (frame) cancelAnimationFrame(frame)
  frame = 0
}

watch(
  busy,
  (running) => {
    if (running) startLoops()
    else stopLoops()
  },
  { immediate: true },
)

onBeforeUnmount(stopLoops)

/** 这一段文字现在该显示多少字（只有正在打的那段会被截断）。 */
function blockText(turn: Turn, index: number, text: string): string {
  return typing.textOf(`${turn.id}#${index}`, text)
}

/** 是否是正在打的那一段：用来在末尾挂一个闪动的光标。 */
function isTypingBlock(turn: Turn, index: number): boolean {
  return typingTail.value?.key === `${turn.id}#${index}`
}

/** 生成中那行提示的文案：块里报字节数，块外报等了多久。 */
function activityText(turn: Turn): string {
  if (turn.buildingBytes) {
    return `模型正在写界面 · 已收到 ${(turn.buildingBytes / 1024).toFixed(1)} KB`
  }
  if (turn.blocks.length === 0) {
    const waited = Math.max(0, (now.value - (turn.startedAt ?? now.value)) / 1000)
    return `等待模型首个响应 · ${waited.toFixed(1)}s`
  }
  const quiet = Math.max(0, (now.value - (turn.lastPartAt ?? turn.startedAt ?? now.value)) / 1000)
  return `等待模型的下一段内容 · ${quiet.toFixed(1)}s`
}

/**
 * 什么时候显示这行。
 *
 * 关键的一条：有内容之后，只有"既没有新内容、打字也追平了"才算安静。否则正常逐字显示
 * 会被说成卡住 —— 而实测模型经常先给一句话、再默写 9 秒界面，那段才是真正需要提示的。
 */
function showsActivity(turn: Turn): boolean {
  if (turn.status !== "streaming") return false
  if (turn.buildingBytes) return true
  if (turn.blocks.length === 0) return true
  if (typing.isRevealing(turn.id)) return false
  return now.value - (turn.lastPartAt ?? 0) > 700
}

function scrollToBottom(): void {
  void nextTick(() => {
    const element = scroller.value
    if (element) element.scrollTop = element.scrollHeight
  })
}

/**
 * 打字期间跟着往下滚，但只在用户本来就贴着底部时才跟。
 *
 * 每帧都读 `scrollHeight` 会有布局开销，所以不做 `nextTick`、直接读当前值：
 * 用户往上翻历史时，这里什么都不做，不会把人拽回底部。
 */
function followTyping(): void {
  const element = scroller.value
  if (!element) return
  const distance = element.scrollHeight - element.scrollTop - element.clientHeight
  if (distance > 160) return
  element.scrollTop = element.scrollHeight
}

watch(() => turns.length, scrollToBottom)
watch(streamingLength, scrollToBottom)
watch(() => typing.shown.value, followTyping)

function submit(): void {
  const text = draft.value.trim()
  if (!text || busy.value) return
  draft.value = ""
  void sendMessage(text)
}

function useSuggestion(text: string): void {
  draft.value = ""
  void sendMessage(text)
}

function onKeydown(event: KeyboardEvent): void {
  // Enter 发送、Shift+Enter 换行：聊天框的默认期望。
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault()
    submit()
  }
}

function kb(bytes?: number): string {
  return bytes ? (bytes / 1024).toFixed(1) : "0"
}
</script>

<template>
  <section class="flex h-full min-h-0 flex-col">
    <div ref="scroller" class="flex flex-1 flex-col gap-[18px] overflow-y-auto px-7 pb-3 pt-6">
      <article v-if="turns.length === 0" class="m-auto max-w-[520px] text-center text-slate-600">
        <h2 class="m-0 mb-2 text-xl font-semibold tracking-tight text-slate-900">一句话，变成能操作的界面</h2>
        <p class="m-0 text-sm leading-7">{{ GREETING }}</p>
        <div class="mt-5 flex flex-wrap justify-center gap-2">
          <Button
            v-for="hint in suggestions"
            :key="hint"
            class="h-auto rounded-full border-slate-200 bg-white px-3 py-1.5 text-[13px] font-normal text-slate-700 hover:border-brand-200 hover:bg-brand-50"
            @click="useSuggestion(hint)"
          >
            {{ hint }}
          </Button>
        </div>
      </article>

      <article
        v-for="turn in turns"
        :key="turn.id"
        class="flex flex-col gap-2"
        :class="turn.role === 'user' ? 'items-end' : 'items-stretch'"
        :data-role="turn.role"
      >
        <p
          v-if="turn.role === 'user'"
          class="m-0 max-w-[78%] whitespace-pre-wrap rounded-[14px] bg-brand-600 px-3.5 py-2.5 text-sm leading-relaxed text-white"
        >{{ turn.text }}</p>

        <p v-else-if="turn.role === 'event'" class="m-0 pl-0.5 text-xs text-slate-400">{{ turn.text }}</p>

        <div v-else class="flex flex-col gap-3 text-sm text-slate-900">
          <template v-for="(block, index) in turn.blocks" :key="index">
            <p v-if="block.type === 'text'" class="answer m-0 whitespace-pre-wrap">{{ blockText(turn, index, block.text) }}<span
                v-if="isTypingBlock(turn, index)"
                class="caret ml-0.5 inline-block h-[1em] w-0.5 animate-[caret-blink_1s_steps(1)_infinite] bg-brand-600 align-[-0.15em]"
              /></p>
            <div v-else-if="block.type === 'surface'" class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <A2uiSurface :surface-id="block.surfaceId" />
            </div>
            <p
              v-else
              class="m-0 rounded-lg bg-slate-100 px-3 py-2 text-[13px] text-slate-600 data-[tone=error]:border data-[tone=error]:border-red-200 data-[tone=error]:bg-red-50 data-[tone=error]:text-red-700"
              :data-tone="block.tone"
            >{{ block.text }}</p>
          </template>

          <p v-if="showsActivity(turn)" class="m-0 flex h-[18px] items-center gap-1 text-xs tabular-nums text-slate-400">
            <span class="size-1.5 rounded-full bg-brand-200 animate-[dot-pulse_1.1s_ease-in-out_infinite]" />
            <span class="size-1.5 rounded-full bg-brand-200 animate-[dot-pulse_1.1s_ease-in-out_infinite] [animation-delay:150ms]" />
            <span class="size-1.5 rounded-full bg-brand-200 animate-[dot-pulse_1.1s_ease-in-out_infinite] [animation-delay:300ms]" />
            <span class="ml-1">{{ activityText(turn) }}</span>
          </p>

          <p v-if="turn.status === 'done' && turn.model" class="m-0 text-[11px] tabular-nums text-slate-400">
            {{ turn.model }}
            <span v-if="turn.promptBytes"> · prompt {{ kb(turn.promptBytes) }}KB</span>
            <span v-if="turn.updates"> · 更新数据 {{ turn.updates }} 处</span>
          </p>
        </div>
      </article>
    </div>

    <form class="flex items-end gap-2.5 border-t border-slate-200 bg-white px-7 pb-5 pt-3.5" @submit.prevent="submit">
      <Textarea
        v-model:value="draft"
        rows="2"
        placeholder="说需求，或者描述要改哪里…（Enter 发送，Shift+Enter 换行）"
        :disabled="busy"
        class="min-h-[68px] flex-1 resize-none rounded-[10px] border-slate-200 px-3 py-2.5 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:ring-[3px] focus-visible:ring-brand-600/10 focus-visible:outline-none"
        @keydown="onKeydown"
      />
      <Button
        type="submit"
        :disabled="busy || !draft.trim()"
        class="h-auto rounded-[10px] border-transparent bg-brand-600 px-4.5 py-2.5 text-sm font-medium text-white hover:bg-brand-500 disabled:bg-brand-200 disabled:text-white"
      >
        {{ busy ? "生成中…" : "发送" }}
      </Button>
    </form>
  </section>
</template>
