import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { clearHighlights, markTarget, pointAt, settle } from "./agent-highlight"

function block(text = "字段"): HTMLDivElement {
  const el = document.createElement("div")
  el.textContent = text
  document.body.appendChild(el)
  return el
}

beforeEach(() => {
  clearHighlights()
  document.body.innerHTML = ""
})

afterEach(() => {
  clearHighlights()
  vi.useRealTimers()
})

test("把一个元素点亮，并在旁边挂上说明角标", async () => {
  const el = block()

  await markTarget(el, "agent 设置「姓名」", { dwell: 0 })

  expect(el.getAttribute("data-agent-target")).toBe("current")
  const chip = document.querySelector(".agent-chip")
  expect(chip?.textContent).toBe("agent 设置「姓名」")
  expect(chip?.getAttribute("aria-hidden")).toBe("true")
})

test("一次只有一个主角：点亮第二个时，第一个退成淡出状态", async () => {
  const first = block("第一个")
  const second = block("第二个")

  await markTarget(first, "agent 点击「新增用户」", { dwell: 0 })
  await markTarget(second, "agent 设置「邮箱」", { dwell: 0 })

  expect(first.getAttribute("data-agent-target")).toBe("settled")
  expect(second.getAttribute("data-agent-target")).toBe("current")
  expect(document.querySelectorAll(".agent-chip")).toHaveLength(1)
})

test("改动落地后标记淡出，随后被摘干净", async () => {
  const el = block()
  await markTarget(el, "agent 点击「创建用户」", { dwell: 0 })

  vi.useFakeTimers()
  settle()
  expect(el.getAttribute("data-agent-target")).toBe("settled")
  expect(document.querySelector(".agent-chip")).toBeNull()

  vi.advanceTimersByTime(800)
  expect(el.hasAttribute("data-agent-target")).toBe(false)
})

test("clearHighlights 立刻收掉所有痕迹", async () => {
  const el = block()
  await markTarget(el, "agent 展开「角色筛选」", { dwell: 0 })

  clearHighlights()

  expect(el.hasAttribute("data-agent-target")).toBe(false)
  expect(document.querySelectorAll(".agent-chip")).toHaveLength(0)
})

test("离页元素和查不到的 ref 都不点亮、也不抛错", async () => {
  const detached = document.createElement("div")

  await markTarget(detached, "agent 点击「幽灵」", { dwell: 0 })
  expect(detached.hasAttribute("data-agent-target")).toBe(false)
  expect(document.querySelectorAll(".agent-chip")).toHaveLength(0)

  expect(await pointAt({ ref: "no-such-ref", component: "input", action: "setValue" })).toBe(
    false,
  )
})
