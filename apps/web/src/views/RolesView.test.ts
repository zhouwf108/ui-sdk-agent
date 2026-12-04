import { fireEvent, render, screen, waitFor } from "@testing-library/vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { beforeEach, expect, test } from "vitest"
import { resetStore } from "@/data/store"
import RolesView from "./RolesView.vue"

beforeEach(() => resetStore())

test("agent 能读到角色定义和权限矩阵的每一行", () => {
  render(RolesView)

  const agent = createAgent({ allow: () => true })
  const entries = agent.snapshot()

  const roleTable = entries.find((entry) => entry.label?.startsWith("角色定义"))
  expect(roleTable, "角色定义表没进快照").toBeTruthy()
  expect(roleTable!.items?.map((item) => item.value)).toEqual(["admin", "editor", "viewer"])
  // 一行一句话，带上在用人数
  expect(roleTable!.items?.[0].label).toContain("1 位用户")

  const matrix = entries.find((entry) => entry.label?.startsWith("权限矩阵"))
  expect(matrix, "权限矩阵没进快照").toBeTruthy()
  expect(matrix!.items).toHaveLength(5)
  // 一行一句话：operation · 管理员可用 · 编辑可用 · 只读可用
  expect(matrix!.items?.[0].label).toContain("管理员可用")
  expect(matrix!.items?.[2].label).toContain("只读不可用")
})

test("新增角色之后，角色表和权限矩阵都多一行", async () => {
  render(RolesView)

  await fireEvent.click(screen.getByRole("button", { name: "新增角色" }))
  const dialog = await screen.findByRole("dialog")
  expect(dialog.textContent).toContain("新增角色")

  await fireEvent.update(screen.getByLabelText("角色名称"), "审计员")
  await fireEvent.update(screen.getByLabelText("标识"), "auditor")
  await fireEvent.update(screen.getByLabelText("说明"), "只做审计，不改数据。")
  await fireEvent.click(screen.getByRole("checkbox", { name: "查看用户列表" }))
  await fireEvent.click(screen.getByRole("button", { name: "创建角色" }))

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  const agent = createAgent({ allow: () => true })
  const snapshot = agent.snapshot()
  const table = snapshot.find((entry) => entry.label?.startsWith("角色定义"))
  expect(table!.items?.map((item) => item.value)).toEqual(["admin", "editor", "viewer", "auditor"])
  expect(table!.items?.at(-1)?.label).toContain("审计员")

  const matrix = snapshot.find((entry) => entry.label?.startsWith("权限矩阵"))
  expect(matrix!.items?.[0].label).toContain("审计员可用")
  expect(matrix!.items?.[1].label).toContain("审计员不可用")
})

test("编辑角色改名字和权限点", async () => {
  render(RolesView)

  await fireEvent.click(screen.getByRole("button", { name: "编辑角色 只读" }))
  await screen.findByRole("dialog")
  expect((screen.getByLabelText("标识") as HTMLInputElement).disabled).toBe(true)

  await fireEvent.update(screen.getByLabelText("角色名称"), "观察者")
  await fireEvent.click(screen.getByRole("checkbox", { name: "新增用户" }))
  await fireEvent.click(screen.getByRole("button", { name: "保存修改" }))

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  const agent = createAgent({ allow: () => true })
  const matrix = agent.snapshot().find((entry) => entry.label?.startsWith("权限矩阵"))
  // 第二行是「新增用户」，刚给观察者打开了
  expect(matrix!.items?.[1].label).toContain("观察者可用")
})

test("还有用户在用的角色不给删，并说明原因", async () => {
  render(RolesView)

  await fireEvent.click(screen.getByRole("button", { name: "删除角色 只读" }))

  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(screen.getByRole("status").textContent).toContain("先给他们换角色再删")
})

test("没人用的角色可以删掉，矩阵里那一列随之消失", async () => {
  render(RolesView)

  // 先建一个没人用的角色
  await fireEvent.click(screen.getByRole("button", { name: "新增角色" }))
  await screen.findByRole("dialog")
  await fireEvent.update(screen.getByLabelText("角色名称"), "临时角色")
  await fireEvent.update(screen.getByLabelText("标识"), "temp")
  await fireEvent.click(screen.getByRole("button", { name: "创建角色" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  await fireEvent.click(screen.getByRole("button", { name: "删除角色 临时角色" }))
  const confirm = await screen.findByRole("alertdialog")
  expect(confirm.textContent).toContain("删除角色「临时角色」？")
  await fireEvent.click(screen.getByRole("button", { name: "删除角色" }))

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(screen.queryByText("临时角色")).toBeNull()

  const agent = createAgent({ allow: () => true })
  const matrix = agent.snapshot().find((entry) => entry.label?.startsWith("权限矩阵"))
  expect(matrix!.items?.[0].label).not.toContain("临时角色")
})
