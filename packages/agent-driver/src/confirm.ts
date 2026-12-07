import type { ConfirmBroker, ConfirmBrokerOptions } from "./types"

/**
 * 确认队列：把「agent 问一句，人答一句」这件事和 UI 解耦。
 *
 * 四条规则都是踩过的坑，所以收进包而不是每个宿主重写一遍：
 *
 * 1. **单飞**。core 的 act 是串行的，正常只有一个问题在等；并发进来的直接拒绝，
 *    否则 `answer(true)` 可能答到另一个人身上。
 * 2. **可中止**。调用方超时或取消时 driver 会 abort，这里按「拒绝」收尾，
 *    免得对话框孤零零挂在页面上。
 * 3. **宿主一卸载就收尾**。只清 `pending` 不复位 Promise，调用方会一直等到
 *    自己的 5 分钟超时。
 * 4. **默认不就绪**（fail closed）：宿主挂载后才 `setReady(true)`。没人能回答时
 *    `ask` 立刻 false，driver 据此判 `needs-person`，而不是干等。
 */
export function createConfirmBroker<Q>(options: ConfirmBrokerOptions = {}): ConfirmBroker<Q> {
  let ready = options.ready ?? false
  let pending: Q | null = null
  let settle: ((ok: boolean) => void) | null = null
  let detach: (() => void) | null = null
  const listeners = new Set<(pending: Q | null) => void>()

  function emit(): void {
    for (const listener of [...listeners]) {
      listener(pending)
    }
  }

  function finish(ok: boolean): void {
    if (!settle) {
      return
    }
    const done = settle
    settle = null
    pending = null
    detach?.()
    detach = null
    emit()
    done(ok)
  }

  function ask(question: Q, signal?: AbortSignal): Promise<boolean> {
    if (!ready || settle) {
      return Promise.resolve(false)
    }

    pending = question
    emit()

    return new Promise<boolean>((resolve) => {
      settle = resolve

      if (!signal) {
        return
      }

      const refuse = () => finish(false)
      if (signal.aborted) {
        finish(false)
        return
      }
      signal.addEventListener("abort", refuse, { once: true })
      detach = () => signal.removeEventListener("abort", refuse)
    })
  }

  return {
    get ready() {
      return ready
    },

    get pending() {
      return pending
    },

    ask,

    answer(ok) {
      finish(ok)
    },

    setReady(next) {
      ready = next
      if (!next) {
        // 框都没了：按「拒绝」收尾，并把 pending 清掉。
        finish(false)
      }
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    reset() {
      settle = null
      pending = null
      detach?.()
      detach = null
      emit()
    },
  }
}
