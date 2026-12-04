import { fireEvent, render, screen, waitFor } from "@testing-library/vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { beforeEach, expect, test } from "vitest"
import { resetStore } from "@/data/store"
import UserManagement from "./UserManagement.vue"

beforeEach(() => resetStore())

const agent = createAgent({ allow: () => true })
/** 只放行无标记步骤的桥：模拟"写操作要人点头"的部署。 */
const guarded = createAgent({ allow: (step) => !step.confirm })

const named = () =>
  agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")

function expectNamed() {
  for (const entry of named()) {
    expect(
      entry.label,
      `${entry.component} ${entry.ref} has no name`
    ).toBeTruthy()
  }
  return named().map((entry) => entry.label)
}

test("an agent finds the filter and adds a user through the dialog", async () => {
  render(UserManagement)

  const labels = expectNamed()
  expect(labels).toContain("角色筛选")
  expect(labels).toContain("新增用户")

  const filtered = await agent.act({
    steps: [{ ref: "角色筛选", action: "setValue", args: ["管理员"] }],
  })
  expect(filtered.ok, filtered.error?.message).toBe(true)
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(5))

  const opened = await agent.act({
    steps: [{ ref: "新增用户", action: "press" }],
  })
  expect(opened.ok, opened.error?.message).toBe(true)
  await screen.findByRole("dialog")

  const inDialog = expectNamed()
  for (const label of ["姓名", "邮箱", "用户角色", "创建用户"]) {
    expect(inDialog, `${label} is missing from the snapshot`).toContain(label)
  }

  const added = await agent.act({
    steps: [
      { ref: "姓名", action: "setValue", args: ["梁小白"] },
      { ref: "邮箱", action: "setValue", args: ["liang@example.com"] },
      { ref: "用户角色", action: "setValue", args: ["编辑"] },
      { ref: "创建用户", action: "press" },
    ],
  })
  expect(added.ok, added.error?.message).toBe(true)
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  await agent.act({
    steps: [{ ref: "角色筛选", action: "setValue", args: ["全部角色"] }],
  })
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(30))
  expect(screen.getByText("梁小白")).toBeTruthy()
})

test("a step marked with data-agent-confirm needs a person", async () => {
  render(UserManagement)

  const opened = await agent.act({ steps: [{ ref: "新增用户", action: "press" }] })
  expect(opened.ok, opened.error?.message).toBe(true)
  await screen.findByRole("dialog")

  await agent.act({
    steps: [
      { ref: "姓名", action: "setValue", args: ["守卫测试"] },
      { ref: "邮箱", action: "setValue", args: ["guard@example.com"] },
    ],
  })

  // 同一个按钮，走"只放行无标记步骤"的桥就该被拒
  const refused = await guarded.act({ steps: [{ ref: "创建用户", action: "press" }] })
  expect(refused.ok).toBe(false)
  expect(screen.queryByText("守卫测试")).toBeNull()
  expect(screen.queryByRole("dialog")).not.toBeNull()

  // 换成放行的桥，同一步就能过
  const allowed = await agent.act({ steps: [{ ref: "创建用户", action: "press" }] })
  expect(allowed.ok, allowed.error?.message).toBe(true)
  await waitFor(() => expect(screen.getByText("守卫测试")).toBeTruthy())
})

test("an agent moves the grid focus", async () => {
  render(UserManagement)

  const grid = named().find((entry) => entry.component === "user-grid")
  expect(grid, "the grid is missing from the snapshot").toBeTruthy()
  expect(grid!.actions).toContain("focusCell")

  const moved = await agent.act({
    steps: [{ ref: grid!.ref, action: "focusCell", args: [{ row: 1, col: 2 }] }],
  })
  expect(moved.ok, moved.error?.message).toBe(true)
  await waitFor(() =>
    expect(document.activeElement?.textContent?.trim()).toBe("编辑")
  )

  await fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" })
  expect(document.activeElement?.textContent?.trim()).toBe("只读")
})
