import { fireEvent, render, screen, waitFor } from "@testing-library/vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { beforeEach, expect, test } from "vitest"
import AgentConfirmHost from "./AgentConfirmHost.vue"
import { askPerson, asking, resetPerson } from "@/lib/confirm-person"

const pending = {
  sentence: "将新增一名用户并写入列表",
  component: "创建用户",
  action: "press",
}

beforeEach(() => {
  resetPerson()
})

test("允许 answers true and closes the prompt", async () => {
  render(AgentConfirmHost)

  const answer = askPerson(pending)
  await screen.findByText(pending.sentence)
  expect(screen.getByText("创建用户")).toBeTruthy()

  await fireEvent.click(screen.getByRole("button", { name: "允许" }))

  expect(await answer).toBe(true)
  await waitFor(() => expect(asking.value).toBeNull())
})

test("拒绝 answers false", async () => {
  render(AgentConfirmHost)

  const answer = askPerson(pending)
  await screen.findByText(pending.sentence)

  await fireEvent.click(screen.getByRole("button", { name: "拒绝" }))

  expect(await answer).toBe(false)
})

test("the agent can't see or press the prompt itself", async () => {
  render(AgentConfirmHost)
  askPerson(pending)
  await screen.findByText(pending.sentence)

  const agent = createAgent({ allow: () => true })
  const entries = agent.snapshot()

  // 整块标了 data-agent-hidden：对话本身不进快照，按钮也不列出来
  expect(entries.map((entry) => entry.label)).not.toContain("需要你确认")
  const buttons = entries.flatMap((entry) => entry.buttons ?? [])
  expect(buttons).not.toContain("允许")
  expect(buttons).not.toContain("拒绝")
})
