import { shallowRef } from "vue"

/** agent 申请的一次确认：一句话说清它要改什么。 */
export type PendingConfirm = {
  /** 来自 `data-agent-confirm`，或者 allow 里自己写的句子。 */
  sentence: string
  /** 发起动作的组件可访问名。 */
  component: string
  /** 动作名，如 press / setValue。 */
  action: string
}

/** 正在等人回答的确认。null 表示没有，确认框据此开合。 */
export const asking = shallowRef<PendingConfirm | null>(null)

/** 页面上有没有挂确认框。没挂就别问，直接拒绝，别让人白等 5 分钟。 */
let hosted = false

let settle: ((ok: boolean) => void) | null = null

/**
 * 把 agent 的确认问题交给页面组件，等人点头。
 *
 * `allowStep` 拿到 core 给的 signal：调用方超时（默认 5 分钟）或被取消时它 abort，
 * 这里按"拒绝"收尾，免得对话框孤零零挂在页面上没人管。
 */
export function askPerson(pending: PendingConfirm, signal?: AbortSignal): Promise<boolean> {
  if (!hosted) {
    return Promise.resolve(false)
  }

  // core 的 act 是串行的，正常只有一个问题在等；并发进来的一律拒绝，免得答错人。
  if (settle) {
    return Promise.resolve(false)
  }

  asking.value = pending

  return new Promise<boolean>((resolve) => {
    function finish(ok: boolean) {
      if (!settle) {
        return
      }
      settle = null
      asking.value = null
      signal?.removeEventListener("abort", refuse)
      resolve(ok)
    }

    function refuse() {
      finish(false)
    }

    settle = finish
    signal?.addEventListener("abort", refuse, { once: true })
  })
}

/** 人点了「允许」(true) 或「拒绝」、「取消」、Esc (false)。 */
export function answerPerson(ok: boolean) {
  settle?.(ok)
}

/** 页面上有没有挂确认框。没挂就别问：driver 直接判 `needs-person`，不占满超时。 */
export function canAskPerson(): boolean {
  return hosted
}

/** 确认框挂载 / 卸载时登记，只由 AgentConfirmHost 调用。 */
export function setConfirmHost(value: boolean) {
  hosted = value
  if (!value) {
    // 框都没了就别让调用方干等：按"拒绝"收尾，它会立刻拿到结果而不是挂到超时。
    settle?.(false)
    asking.value = null
  }
}

/** 测试用：清掉挂着的确认，免得用例之间串味。 */
export function resetPerson() {
  settle = null
  asking.value = null
}
