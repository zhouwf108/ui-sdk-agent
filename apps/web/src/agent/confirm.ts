import { shallowRef } from "vue"
import { createConfirmBroker } from "@ui-sdk-agent/driver/confirm"

/** 一次待确认的请求。 */
export type PendingConfirm = {
  sentence: string
  component: string
  action: string
}

/** 队列规则在包里，这里只把挂起的请求映射成响应式值。 */
export const confirm = createConfirmBroker<PendingConfirm>()

/** 确认框据此开合。 */
export const asking = shallowRef<PendingConfirm | null>(null)

confirm.subscribe((pending) => {
  asking.value = pending
})
