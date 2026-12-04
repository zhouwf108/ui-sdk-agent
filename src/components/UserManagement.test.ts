import { fireEvent, render, screen, waitFor } from "@testing-library/vue"
import { beforeEach, expect, test } from "vitest"
import { resetStore } from "@/data/store"
import UserManagement from "./UserManagement.vue"

// store 是模块级单例：每个用例从种子数据开始，否则上一条新增的用户会漏到下一条。
beforeEach(() => resetStore())

const COLS = 5

test("renders every user as a grid cell with one tab stop", () => {
  render(UserManagement)
  const cells = screen.getAllByRole("gridcell")
  expect(cells).toHaveLength(5 * COLS)
  expect(cells.filter((cell) => cell.tabIndex === 0)).toHaveLength(1)
  expect(screen.getByRole("grid", { name: /用户列表/ })).toBeTruthy()
})

test("filters the table by role", async () => {
  render(UserManagement)
  await fireEvent.click(screen.getByRole("combobox"))
  const option = await screen.findByRole("option", { name: "管理员" })
  await fireEvent.click(option)
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(COLS))
  expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("管理员")
})

test("adds a user from the dialog and returns focus to the trigger", async () => {
  render(UserManagement)
  const trigger = screen.getByRole("button", { name: "新增用户" })
  await fireEvent.click(trigger)
  const dialog = await screen.findByRole("dialog", { name: /新增用户/ })
  expect(dialog).toBeTruthy()

  await fireEvent.update(screen.getByLabelText("姓名"), "测试用户")
  await fireEvent.update(screen.getByLabelText("邮箱"), "new@example.com")
  await fireEvent.click(screen.getByRole("button", { name: "创建用户" }))

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(screen.getAllByRole("gridcell")).toHaveLength(6 * COLS)
  expect(screen.getByText("测试用户")).toBeTruthy()
  expect(document.activeElement).toBe(trigger)
})

test("edits a user from its row and keeps the row in place", async () => {
  render(UserManagement)
  await fireEvent.click(screen.getByRole("button", { name: "编辑 陈可" }))

  const dialog = await screen.findByRole("dialog")
  expect(dialog.textContent).toContain("编辑用户")
  expect((screen.getByLabelText("姓名") as HTMLInputElement).value).toBe("陈可")

  await fireEvent.update(screen.getByLabelText("姓名"), "陈可可")
  await fireEvent.click(screen.getByRole("button", { name: "保存修改" }))

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(screen.getByText("陈可可")).toBeTruthy()
  expect(screen.queryByText("陈可")).toBeNull()
  // 编辑不会新增行
  expect(screen.getAllByRole("gridcell")).toHaveLength(5 * COLS)
  expect(document.activeElement?.getAttribute("aria-label")).toBe("编辑 陈可可")
})

test("deletes a user only after the confirmation dialog", async () => {
  render(UserManagement)
  await fireEvent.click(screen.getByRole("button", { name: "删除 吴桐" }))

  const confirm = await screen.findByRole("alertdialog")
  expect(confirm.textContent).toContain("删除用户「吴桐」？")

  await fireEvent.click(screen.getByRole("button", { name: "取消" }))
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(screen.getByText("吴桐")).toBeTruthy()

  await fireEvent.click(screen.getByRole("button", { name: "删除 吴桐" }))
  await screen.findByRole("alertdialog")
  await fireEvent.click(screen.getByRole("button", { name: "删除用户" }))

  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(4 * COLS))
  expect(screen.queryByText("吴桐")).toBeNull()
})

test("keeps the dialog open when either required field is empty", async () => {
  render(UserManagement)
  await fireEvent.click(screen.getByRole("button", { name: "新增用户" }))
  await screen.findByRole("dialog")

  await fireEvent.update(screen.getByLabelText("姓名"), "测试用户")
  await fireEvent.click(screen.getByRole("button", { name: "创建用户" }))
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(5 * COLS))
  expect(screen.getByRole("dialog")).toBeTruthy()

  await fireEvent.update(screen.getByLabelText("姓名"), "")
  await fireEvent.update(screen.getByLabelText("邮箱"), "kept@example.com")
  await fireEvent.click(screen.getByRole("button", { name: "创建用户" }))
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(5 * COLS))
  expect(screen.getByRole("dialog")).toBeTruthy()
})

test("sorts from the header button and reports aria-sort", async () => {
  render(UserManagement)

  const names = () =>
    screen.getAllByRole("gridcell").filter((_, index) => index % COLS === 0)
  const before = names().map((cell) => cell.textContent?.trim())
  const sortButton = screen.getByRole("button", { name: /姓名/ })

  await fireEvent.click(sortButton)
  await waitFor(() => expect(names()[0].textContent?.trim()).not.toBe(before[0]))
  expect(screen.getByRole("columnheader", { name: /姓名/ }).getAttribute("aria-sort")).toBe(
    "ascending",
  )

  const ascending = names().map((cell) => cell.textContent?.trim())
  await fireEvent.click(sortButton)
  await waitFor(() => expect(names()[0].textContent?.trim()).toBe(ascending[4]))
  expect(screen.getByRole("columnheader", { name: /姓名/ }).getAttribute("aria-sort")).toBe(
    "descending",
  )
})

test("keeps one tab stop after the filtered rows shrink", async () => {
  render(UserManagement)
  const cells = screen.getAllByRole("gridcell")

  // 把活动单元格放到最后一行
  await fireEvent.pointerDown(cells[cells.length - 1])
  expect(cells[cells.length - 1].getAttribute("tabindex")).toBe("0")

  // 筛选后只剩一行，原来的 (4, 4) 越界
  await fireEvent.click(screen.getByRole("combobox"))
  await fireEvent.click(await screen.findByRole("option", { name: "管理员" }))
  await waitFor(() => expect(screen.getAllByRole("gridcell")).toHaveLength(COLS))

  const remaining = screen.getAllByRole("gridcell")
  expect(remaining.filter((cell) => cell.tabIndex === 0)).toHaveLength(1)
  expect(remaining[0].getAttribute("tabindex")).toBe("0")
})

test("shows TanStack Form errors through the ui-sdk field", async () => {
  render(UserManagement)
  await fireEvent.click(screen.getByRole("button", { name: "新增用户" }))
  await screen.findByRole("dialog")

  await fireEvent.click(screen.getByRole("button", { name: "创建用户" }))
  expect(await screen.findByText("请输入姓名")).toBeTruthy()
  expect(screen.getByText("请输入邮箱")).toBeTruthy()
  expect(screen.getByLabelText("姓名").getAttribute("aria-invalid")).toBe("true")

  await fireEvent.update(screen.getByLabelText("邮箱"), "not-an-email")
  await fireEvent.click(screen.getByRole("button", { name: "创建用户" }))
  expect(await screen.findByText("邮箱格式不正确")).toBeTruthy()

  expect(screen.getByRole("dialog")).toBeTruthy()
  expect(screen.getAllByRole("gridcell")).toHaveLength(5 * COLS)
})
