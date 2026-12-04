import { expect, test } from "vitest"
import { COMMAND_HELP, parseCommand } from "./agent-commands"

test("parses a filter command with and without a space", () => {
  expect(parseCommand("筛编辑")).toEqual({ kind: "filter", role: "editor" })
  expect(parseCommand("只看 管理员")).toEqual({ kind: "filter", role: "admin" })
})

test("resets the filter with a bare word", () => {
  expect(parseCommand("全部")).toEqual({ kind: "filter", role: "all" })
  expect(parseCommand("  重置筛选 ")).toEqual({ kind: "filter", role: "all" })
})

test("turns one-based positions into zero-based ones", () => {
  expect(parseCommand("定位 2 3")).toEqual({ kind: "focus", row: 1, col: 2 })
  expect(parseCommand("定位 甲 3").kind).toBe("invalid")
  expect(parseCommand("定位 0 1").kind).toBe("invalid")
})

test("parses add commands and defaults the role to viewer", () => {
  expect(parseCommand("加人 张三 zhang@example.com 编辑")).toEqual({
    kind: "add",
    name: "张三",
    email: "zhang@example.com",
    role: "editor",
  })
  expect(parseCommand("新增用户 李四 li@example.com")).toEqual({
    kind: "add",
    name: "李四",
    email: "li@example.com",
    role: "viewer",
  })
})

test("rejects an add command without an email", () => {
  const parsed = parseCommand("加人 张三")
  expect(parsed.kind).toBe("invalid")
  expect(parsed.kind === "invalid" && parsed.message).toContain("加人 <姓名> <邮箱>")
})

test("accepts every alias verb", () => {
  expect(parseCommand("过滤 只读")).toEqual({ kind: "filter", role: "viewer" })
  expect(parseCommand("焦点 1 2")).toEqual({ kind: "focus", row: 0, col: 1 })
  expect(parseCommand("跳转 3 4")).toEqual({ kind: "focus", row: 2, col: 3 })
  expect(parseCommand("重置")).toEqual({ kind: "filter", role: "all" })
  expect(parseCommand("新增 王五 wang@example.com 管理员")).toEqual({
    kind: "add",
    name: "王五",
    email: "wang@example.com",
    role: "admin",
  })
  expect(parseCommand("加人 张三 zhang.example.com").kind).toBe("invalid")
})

test("answers help and falls back to unknown", () => {
  expect(parseCommand("帮助")).toEqual({ kind: "help" })
  expect(parseCommand("help")).toEqual({ kind: "help" })
  expect(parseCommand("这是一句废话")).toEqual({ kind: "unknown", input: "这是一句废话" })
  expect(COMMAND_HELP.join("\n")).toContain("加人")
})
