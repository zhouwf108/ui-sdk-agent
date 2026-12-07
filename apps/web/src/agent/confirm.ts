import { shallowRef } from "vue"
import { createConfirmBroker } from "@ui-sdk-agent/driver/confirm"

/** agent 申请的一次确认：一句话说清它要改什么。 */
export type PendingConfirm = {
  /** 来自 `data-agent-confirm`，或者 allow 里自己写的句子。 */
  sentence: string
  /** 发起动作的组件可访问名。 */
  component: string
  /** 动作名，如 press / setValue。 */
  action: string
}

/**
 * 队列规则（单飞、可中止、卸载即收尾、默认不就绪）都在包里，
 * 这里只做一件事：把 `pending` 映射成 Vue 的响应式值，交给 AgentConfirmHost。
 */
const broker = createConfirmBroker<PendingConfirm>()

/** 正在等人回答的确认。null 表示没有，确认框据此开合。 */
export const asking = shallowRef<PendingConfirm | null>(null)

broker.subscribe((pending) => {
  asking.value = pending
})

/**
 * 把 agent 的确认问题交给页面组件，等人点头。
 *
 * `allowStep` 拿到 core 给的 signal：调用方超时（默认 5 分钟）或被取消时它 abort，
 * 包内按"拒绝"收尾，免得对话框孤零零挂在页面上没人管。
 */
export function askPerson(pending: PendingConfirm, signal?: AbortSignal): Promise<boolean> {
  return broker.ask(pending, signal)
}

/** 人点了「允许」(true) 或「拒绝」、「取消」、Esc (false)。 */
export function answerPerson(ok: boolean) {
  broker.answer(ok)
}

/** 页面上有没有挂确认框。没挂就别问：driver 直接判 `needs-person`，不占满超时。 */
export function canAskPerson(): boolean {
  return broker.ready
}

/** 确认框挂载 / 卸载时登记，只由 AgentConfirmHost 调用。 */
export function setConfirmHost(value: boolean) {
  // 卸载时包内会按「拒绝」收尾并清掉 pending，调用方立刻拿到结果而不是挂到超时。
  broker.setReady(value)
}

/** 测试用：清掉挂着的确认，免得用例之间串味。 */
export function resetPerson() {
  broker.reset()
}
