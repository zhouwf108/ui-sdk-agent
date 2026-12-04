import { fireEvent, render, screen, waitFor, within } from "@testing-library/vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { defineComponent, h } from "vue"
import { beforeEach, expect, test } from "vitest"
import { allowStep } from "@/agent"
import { resetStore } from "@/data/store"
import AgentPanel from "./AgentPanel.vue"
import UserManagement from "./UserManagement.vue"

// store 是模块级单例：每条命令都可能写数据，用例之间要隔离。
beforeEach(() => resetStore())

// 面板和页面共用同一个桥，测试里通过 :bridge 注入。
// allow 用应用真实的策略：面板命令由本人发出，withPersonPresent 会放行带确认标记的步骤。
const agent = createAgent({ allow: allowStep })

/** 和 App.vue 一样把页面和面板挂在同一个根下，ui-sdk 的 id 才不会两套计数撞车。 */
const Page = defineComponent({
  setup() {
    return () => h("div", null, [h(UserManagement), h(AgentPanel, { bridge: agent })])
  },
})

async function openPanel() {
  render(Page)
  await fireEvent.click(screen.getByRole("button", { name: "Agent（DEV）" }))
}

async function runCommand(text: string) {
  const before = resultText()
  await fireEvent.update(screen.getByLabelText("命令"), text)
  await fireEvent.click(screen.getByRole("button", { name: "运行" }))
  // act 要等组件把值收下才 resolve，所以等结果区换字，而不是只看表格
  await waitFor(() => expect(resultText()).not.toBe(before), { timeout: 5000 })
}

function resultText(): string {
  return screen.getByRole("status").textContent?.trim() ?? ""
}

function changeEntries(): string[] {
  const log = screen.getByRole("log", { name: "页面变化（来自人）" })
  return within(log)
    .queryAllByRole("listitem")
    .map((item) => item.textContent?.trim() ?? "")
}

test("runs a filter command through the bridge", async () => {
  await openPanel()

  await runCommand("筛编辑")

  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(10))
  expect(screen.getByText("已执行")).toBeTruthy()
})

test("shows a hint instead of throwing for a command it cannot read", async () => {
  await openPanel()

  await runCommand("这是一句废话")

  await waitFor(() => expect(screen.getByText(/无法识别这条命令/)).toBeTruthy())
  expect(screen.getAllByRole("gridcell")).toHaveLength(25)
})

test("adds a user in one call", async () => {
  await openPanel()

  await runCommand("加人 面板测试 panel@example.com 只读")

  await waitFor(() => expect(screen.getByText("面板测试")).toBeTruthy())
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(30))
})

test("lists a person's changes and stays quiet about the agent's own", async () => {
  await openPanel()
  expect(changeEntries()).toHaveLength(0)

  await fireEvent.click(screen.getByRole("combobox"))
  await fireEvent.click(await screen.findByRole("option", { name: "管理员" }))
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(5))

  await waitFor(() =>
    expect(changeEntries().some((entry) => entry.includes("角色筛选"))).toBe(true),
  )
  const before = changeEntries().length

  await runCommand("筛编辑")
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(10))

  expect(changeEntries()).toHaveLength(before)
  expect(changeEntries().some((entry) => entry.includes("（agent）"))).toBe(false)
})
