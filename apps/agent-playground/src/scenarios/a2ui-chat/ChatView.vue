<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { A2uiSurface } from "@ui-sdk-a2ui/vue"
import { GREETING, busy, sendMessage, turns } from "./chat"
import type { Turn } from "./chat"

const draft = ref("")
const scroller = ref<HTMLElement | null>(null)

const suggestions = ["帮我做个差旅报销单", "我要请假三天", "看看本周经营数据"]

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

watch(
  busy,
  (running) => {
    if (running) {
      now.value = Date.now()
      ticker ??= setInterval(() => (now.value = Date.now()), 200)
      return
    }
    if (ticker) clearInterval(ticker)
    ticker = undefined
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (ticker) clearInterval(ticker)
})

/** 生成中那行提示的文案：块里报字节数，块外报已经等了多久。 */
function activityText(turn: Turn): string {
  if (turn.buildingBytes) {
    return `模型正在写界面 · 已收到 ${(turn.buildingBytes / 1024).toFixed(1)} KB`
  }
  const waited = Math.max(0, (now.value - (turn.startedAt ?? now.value)) / 1000)
  return `等待模型首个响应 · ${waited.toFixed(1)}s`
}

/** 什么时候显示这行：还没有任何内容，或者模型正憋着一张界面。 */
function showsActivity(turn: Turn): boolean {
  return turn.status === "streaming" && (turn.blocks.length === 0 || Boolean(turn.buildingBytes))
}

function scrollToBottom(): void {
  void nextTick(() => {
    const element = scroller.value
    if (element) element.scrollTop = element.scrollHeight
  })
}

watch(() => turns.length, scrollToBottom)
watch(streamingLength, scrollToBottom)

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
  <section class="chat">
    <div ref="scroller" class="chat-scroll">
      <article v-if="turns.length === 0" class="empty">
        <h2>一句话，变成能操作的界面</h2>
        <p>{{ GREETING }}</p>
        <div class="empty-hints">
          <button v-for="hint in suggestions" :key="hint" type="button" class="hint" @click="useSuggestion(hint)">
            {{ hint }}
          </button>
        </div>
      </article>

      <article v-for="turn in turns" :key="turn.id" class="turn" :data-role="turn.role">
        <p v-if="turn.role === 'user'" class="bubble user">{{ turn.text }}</p>

        <p v-else-if="turn.role === 'event'" class="event-line">{{ turn.text }}</p>

        <div v-else class="bubble assistant">
          <template v-for="(block, index) in turn.blocks" :key="index">
            <p v-if="block.type === 'text'" class="answer">{{ block.text }}</p>
            <div v-else-if="block.type === 'surface'" class="surface">
              <A2uiSurface :surface-id="block.surfaceId" />
            </div>
            <p v-else class="notice" :data-tone="block.tone">{{ block.text }}</p>
          </template>

          <p v-if="showsActivity(turn)" class="activity">
            <span class="dot" /><span class="dot" /><span class="dot" />
            <span class="activity-text">{{ activityText(turn) }}</span>
          </p>

          <p v-if="turn.status === 'done' && turn.model" class="turn-meta">
            {{ turn.model }}
            <span v-if="turn.promptBytes"> · prompt {{ kb(turn.promptBytes) }}KB</span>
            <span v-if="turn.updates"> · 更新数据 {{ turn.updates }} 处</span>
          </p>
        </div>
      </article>
    </div>

    <form class="composer" @submit.prevent="submit">
      <textarea
        v-model="draft"
        rows="2"
        placeholder="说需求，或者描述要改哪里…（Enter 发送，Shift+Enter 换行）"
        :disabled="busy"
        @keydown="onKeydown"
      />
      <button type="submit" class="send" :disabled="busy || !draft.trim()">
        {{ busy ? "生成中…" : "发送" }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.chat-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 24px 28px 12px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  scroll-behavior: smooth;
}

.empty {
  margin: auto;
  max-width: 520px;
  text-align: center;
  color: #4b5563;
}

.empty h2 {
  margin: 0 0 8px;
  font-size: 20px;
  color: #111827;
  letter-spacing: -0.01em;
}

.empty p {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
}

.empty-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-top: 20px;
}

.hint {
  padding: 7px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  background: #fff;
  color: #374151;
  font-size: 13px;
  cursor: pointer;
}

.hint:hover {
  border-color: #c7d2fe;
  background: #f5f7ff;
}

.turn {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.turn[data-role="user"] {
  align-items: flex-end;
}

.bubble {
  max-width: 100%;
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.65;
}

.bubble.user {
  padding: 10px 14px;
  background: #4f46e5;
  color: #fff;
  max-width: 78%;
  white-space: pre-wrap;
}

.bubble.assistant {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #111827;
}

.answer {
  margin: 0;
  white-space: pre-wrap;
}

.surface {
  padding: 16px 18px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(17 24 39 / 4%);
}

.notice {
  margin: 0;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 13px;
  background: #f3f4f6;
  color: #4b5563;
}

.notice[data-tone="error"] {
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
}

.event-line {
  margin: 0;
  font-size: 12px;
  color: #9ca3af;
  padding-left: 2px;
}

.turn-meta {
  margin: 0;
  font-size: 11px;
  color: #9ca3af;
  font-variant-numeric: tabular-nums;
}

.activity {
  display: flex;
  gap: 4px;
  align-items: center;
  margin: 0;
  height: 18px;
  font-size: 12px;
  color: #9ca3af;
  font-variant-numeric: tabular-nums;
}

.activity-text {
  margin-left: 4px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #c7d2fe;
  animation: pulse 1.1s ease-in-out infinite;
}

.dot:nth-child(2) {
  animation-delay: 0.15s;
}

.dot:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

.composer {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  padding: 14px 28px 20px;
  border-top: 1px solid #eef0f3;
  background: #fff;
}

.composer textarea {
  flex: 1;
  resize: none;
  padding: 10px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  outline: none;
}

.composer textarea:focus {
  border-color: #a5b4fc;
  box-shadow: 0 0 0 3px rgb(79 70 229 / 10%);
}

.send {
  padding: 10px 18px;
  border: none;
  border-radius: 10px;
  background: #4f46e5;
  color: #fff;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.send:disabled {
  background: #c7d2fe;
  cursor: not-allowed;
}
</style>
