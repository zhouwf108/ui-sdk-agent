import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { elementOf } from "@ui-sdk/vue/observe"
import { clearHighlights, highlight, pointAt } from "./agent-highlight"

vi.mock("@ui-sdk/vue/observe", () => ({ elementOf: vi.fn() }))

const refToElement = vi.mocked(elementOf)

beforeEach(() => {
  highlight.update({ dwellMs: 0 })
  refToElement.mockReset()
  document.body.innerHTML = ""
})

afterEach(() => {
  clearHighlights()
})

describe("agent-highlight adapter", () => {
  it("把 ref 交给 vue 的 elementOf，再让包去画", async () => {
    const el = document.createElement("div")
    document.body.appendChild(el)
    refToElement.mockReturnValue(el)

    const ok = await pointAt({
      ref: "c7",
      component: "input",
      label: "姓名",
      action: "setValue",
    })

    expect(ok).toBe(true)
    expect(refToElement).toHaveBeenCalledWith("c7")
    expect(el.getAttribute("data-uis-agent-target")).toBe("current")
    expect(document.querySelector(".uis-agent-chip")?.textContent).toBe("agent 设置「姓名」")
  })

  it("elementOf 抛错时当作找不到，不打断 allow", async () => {
    refToElement.mockImplementation(() => {
      throw new Error("unknown ref")
    })

    expect(await pointAt({ ref: "gone", component: "input", action: "setValue" })).toBe(false)
    expect(document.querySelectorAll(".uis-agent-chip")).toHaveLength(0)
  })

  it("clearHighlights 换路由时收干净", async () => {
    const el = document.createElement("div")
    document.body.appendChild(el)
    refToElement.mockReturnValue(el)
    await pointAt({ ref: "c7", component: "input", action: "press" })

    clearHighlights()

    expect(el.hasAttribute("data-uis-agent-target")).toBe(false)
    expect(document.querySelectorAll(".uis-agent-chip")).toHaveLength(0)
  })
})
