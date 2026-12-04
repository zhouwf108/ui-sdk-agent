<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { raiseAgentFrame } from "@/lib/agent-frame"
import { answerPerson, asking, setConfirmHost } from "@/lib/confirm-person"

/**
 * agent 的确认框。
 *
 * 三个要点：
 * - 数据驱动而不是阻塞：allow 返回 Promise，人点完才继续，页面照常渲染；
 * - 整块标了 data-agent-hidden，agent 看不见也点不到「允许」——否则它自己确认自己；
 * - 用原生 <dialog> + showModal 而不是 ui-sdk 的 Dialog：页面里可能已经开着
 *   一个 ui-sdk 弹窗，而它的弹层管理器在另一个 dialog 开着时会把这层排队，
 *   结果就是"确认请求挂起、框却不出现"。原生 dialog 直接进 top layer，
 *   叠在已有弹窗之上，跟谁都不抢。
 */
const open = computed(() => asking.value !== null)
const panel = ref<HTMLDialogElement | null>(null)
const rejectButton = ref<HTMLButtonElement | null>(null)

watch(open, async (value) => {
  await nextTick()
  const element = panel.value
  if (!element) return
  if (value) {
    // jsdom 没实现 showModal，测试里退化成普通 open，断言仍可跑
    if (typeof element.showModal === "function") element.showModal()
    else element.setAttribute("open", "")
    // showModal 会把 dialog 排到 top layer 最上面，把它上面那圈「等待你确认」再抬回来
    raiseAgentFrame()
    rejectButton.value?.focus()
  } else if (element.open && typeof element.close === "function") {
    element.close()
  } else {
    element.removeAttribute("open")
  }
})

/** Esc 归"拒绝"：没明说允许就不执行。 */
function onCancel(event: Event) {
  event.preventDefault()
  answerPerson(false)
}

/**
 * 浏览器自己把框关掉（比如它被移出 top layer）时也要收尾，
 * 否则调用方会一直等一个再也不会有人回答的问题。
 */
function onClose() {
  if (asking.value !== null) answerPerson(false)
}

onMounted(() => setConfirmHost(true))
onBeforeUnmount(() => setConfirmHost(false))
</script>

<template>
  <Teleport to="body">
    <dialog
      v-if="open"
      ref="panel"
      data-agent-hidden
      aria-labelledby="agent-ask-title"
      aria-describedby="agent-ask-sentence"
      class="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl backdrop:bg-neutral-950/45"
      @cancel="onCancel"
      @close="onClose"
    >
      <div class="flex items-start gap-3">
        <span
          aria-hidden="true"
          class="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700"
        >
          <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M8 2.5 1.9 13h12.2L8 2.5Z" stroke-linejoin="round" />
            <path d="M8 6v3.2M8 11.2v.1" stroke-linecap="round" />
          </svg>
        </span>
        <div class="flex min-w-0 flex-col gap-1">
          <h2 id="agent-ask-title" class="text-base font-semibold tracking-tight">需要你确认</h2>
          <p class="text-sm text-neutral-600">
            agent 要做一个会改动数据的动作，允许后才会生效。
          </p>
        </div>
      </div>

      <p
        id="agent-ask-sentence"
        class="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900"
      >
        {{ asking?.sentence }}
      </p>

      <dl class="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1 text-xs">
        <dt class="text-neutral-500">组件</dt>
        <dd class="truncate font-medium text-neutral-800">{{ asking?.component }}</dd>
        <dt class="text-neutral-500">动作</dt>
        <dd class="font-mono text-neutral-800">{{ asking?.action }}</dd>
      </dl>

      <div class="mt-6 flex justify-end gap-2">
        <button
          ref="rejectButton"
          type="button"
          class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          @click="answerPerson(false)"
        >
          拒绝
        </button>
        <button
          type="button"
          class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          @click="answerPerson(true)"
        >
          允许
        </button>
      </div>
    </dialog>
  </Teleport>
</template>
