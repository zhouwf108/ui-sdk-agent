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
 * 队列规则（单飞、可中止、卸载即收尾、默认不就绪）都在包里。
 * 这里只留真正属于 Vue 的一件事：把 `pending` 映射成响应式值。
 */
export const confirm = createConfirmBroker<PendingConfirm>()

/** 正在等人回答的确认。null 表示没有，确认框据此开合。 */
export const asking = shallowRef<PendingConfirm | null>(null)

confirm.subscribe((pending) => {
  asking.value = pending
})
