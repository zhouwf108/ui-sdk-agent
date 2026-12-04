import { fireEvent, render, screen } from "@testing-library/vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { expect, test } from "vitest"
import { nextTick } from "vue"
import AgentConfirmHost from "./AgentConfirmHost.vue"
import UserManagement from "./UserManagement.vue"
import { answerPerson, askPerson, asking, resetPerson } from "@/lib/confirm-person"

const pending = {
  sentence: "将新增一名用户并写入列表",
  component: "创建用户",
  action: "press",
}

test("the prompt survives while the 新增用户 dialog is open", async () => {
  resetPerson()
  render({
    components: { UserManagement, AgentConfirmHost },
    template: "<UserManagement /><AgentConfirmHost />",
  })

  const opener = createAgent({ allow: () => true })
  const opened = await opener.act({ steps: [{ ref: "新增用户", action: "press" }] })
  expect(opened.ok, opened.error?.message).toBe(true)
  await screen.findByRole("dialog")

  const answer = askPerson(pending)
  await nextTick()
  // 让人来得及点头：确认框不该在出现的同时自己关掉
  expect(asking.value).not.toBeNull()

  const closed = await Promise.race([
    answer.then((ok) => `answered:${ok}`),
    new Promise((resolve) => setTimeout(() => resolve("still waiting"), 300)),
  ])
  expect(closed).toBe("still waiting")
})

test("a click that lands outside doesn't answer for the person", async () => {
  resetPerson()
  render(AgentConfirmHost)

  const answer = askPerson(pending)
  await screen.findByText(pending.sentence)

  // agent 的 press 会真的派发点击，坐标落在框外；这不能被当成"拒绝"
  await fireEvent.pointerDown(document.body)
  await fireEvent.click(document.body)
  await nextTick()

  expect(asking.value).not.toBeNull()
  const closed = await Promise.race([
    answer.then((ok) => `answered:${ok}`),
    new Promise((resolve) => setTimeout(() => resolve("still waiting"), 200)),
  ])
  expect(closed).toBe("still waiting")

  answerPerson(false)
  expect(await answer).toBe(false)
})
