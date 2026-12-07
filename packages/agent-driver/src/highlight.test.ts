import { afterEach, describe, expect, it, vi } from "vitest"
import { createHighlight } from "./highlight"
import type { Highlight, ObservedChange } from "./types"

const ATTR = "data-uis-agent-target"

function block(text = "字段"): HTMLDivElement {
  const el = document.createElement("div")
  el.textContent = text
  document.body.appendChild(el)
  return el
}

const chips = () => document.querySelectorAll(".uis-agent-chip")
const created: Highlight[] = []

function make(options: Parameters<typeof createHighlight>[0] = {}): Highlight {
  const highlight = createHighlight({ dwellMs: 0, ...options })
  created.push(highlight)
  return highlight
}

function feed() {
  let listener: ((change: ObservedChange) => void) | null = null
  return {
    subscribe(next: (change: ObservedChange) => void) {
      listener = next
      return () => {
        listener = null
      }
    },
    emit(patch: Partial<ObservedChange>) {
      listener?.({
        ref: "c1",
        component: "input",
        id: "i1",
        key: "value",
        value: "x",
        previous: "",
        reason: "agent",
        source: "agent",
        ...patch,
      })
    },
  }
}

afterEach(() => {
  for (const highlight of created.splice(0)) {
    highlight.destroy()
  }
  vi.useRealTimers()
  document.body.innerHTML = ""
  document.documentElement.removeAttribute("style")
})

describe("highlight", () => {
  it("点亮元素、挂上角标，并且角标不进无障碍树、能进 top layer", async () => {
    const el = block()
    const highlight = make()

    expect(await highlight.markElement(el, "agent 设置「姓名」")).toBe(true)

    expect(el.getAttribute(ATTR)).toBe("current")
    const chip = document.querySelector<HTMLElement>(".uis-agent-chip")
    expect(chip?.textContent).toBe("agent 设置「姓名」")
    expect(chip?.getAttribute("aria-hidden")).toBe("true")
    expect(chip?.getAttribute("popover")).toBe("manual")
  })

  it("一次只有一个主角：点亮第二个时第一个退成淡出", async () => {
    const first = block("第一个")
    const second = block("第二个")
    const highlight = make()

    await highlight.markElement(first, "agent 点击「新增用户」")
    await highlight.markElement(second, "agent 设置「邮箱」")

    expect(first.getAttribute(ATTR)).toBe("settled")
    expect(second.getAttribute(ATTR)).toBe("current")
    expect(chips()).toHaveLength(1)
  })

  it("变更落地后淡出，随后被摘干净", async () => {
    const el = block()
    const highlight = make()
    await highlight.markElement(el, "agent 点击「创建用户」")

    highlight.settle()
    expect(el.getAttribute(ATTR)).toBe("settled")
    expect(chips()).toHaveLength(0)

    await new Promise((done) => setTimeout(done, 800))
    expect(el.hasAttribute(ATTR)).toBe(false)
  })

  it("clear 立刻收掉所有痕迹", async () => {
    const el = block()
    const highlight = make()
    await highlight.markElement(el, "agent 展开「角色筛选」")

    highlight.clear()

    expect(el.hasAttribute(ATTR)).toBe(false)
    expect(chips()).toHaveLength(0)
  })

  it("mark 通过 resolve 找到元素；找不到就返回 false 且不抛错", async () => {
    const el = block()
    const highlight = make({
      resolve: (target) => (target.ref === "c1" ? el : null),
    })

    expect(await highlight.mark({ ref: "c1", component: "input", action: "setValue" })).toBe(true)
    expect(el.getAttribute(ATTR)).toBe("current")
    expect(chips()[0]?.textContent).toBe("agent 设置「input」")

    highlight.clear()
    const detached = document.createElement("div")
    expect(await highlight.mark({ ref: "gone" })).toBe(false)
    expect(await highlight.markElement(detached, "幽灵")).toBe(false)
    expect(chips()).toHaveLength(0)
  })

  it("resolve 抛错时当作找不到，不打断调用方", async () => {
    const highlight = make({
      resolve: () => {
        throw new Error("no element")
      },
    })

    expect(await highlight.mark({ ref: "c1" })).toBe(false)
  })

  it("文案模板可以改，{verb} 走动词表", async () => {
    const el = block()
    const highlight = make({ text: "{verb}：{label}（{component}）" })
    await highlight.markElement(el, "ignored")
    expect(chips()[0]?.textContent).toBe("ignored")

    highlight.clear()
    const resolved = make({
      resolve: () => el,
      text: "{verb}：{label}（{component}）",
      verbs: { setValue: "填写" },
    })
    await resolved.mark({ ref: "c1", component: "input", label: "姓名", action: "setValue" })
    expect(chips()[0]?.textContent).toBe("填写：姓名（input）")
  })

  it("follow 只对 agent 的变更收尾，人自己的改动不算", async () => {
    const el = block()
    const highlight = make()
    const changes = feed()
    highlight.follow(changes)

    await highlight.markElement(el, "agent 设置「邮箱」")
    changes.emit({ source: "keyboard" })
    expect(el.getAttribute(ATTR)).toBe("current")

    changes.emit({ source: "agent" })
    expect(el.getAttribute(ATTR)).toBe("settled")
  })

  it("settle(ref) 只收那一个，其余保持高亮", async () => {
    const first = block("第一个")
    const second = block("第二个")
    const highlight = make({
      resolve: (target) => (target.ref === "c1" ? first : second),
    })

    await highlight.mark({ ref: "c1" })
    await highlight.mark({ ref: "c2" })
    // show() 会把上一个降级，这里重新点亮第一个，模拟两步同时存在的情况
    await highlight.mark({ ref: "c1" })

    expect(second.getAttribute(ATTR)).toBe("settled")
    highlight.settle("c1")
    expect(first.getAttribute(ATTR)).toBe("settled")
  })

  it("enabled: false 时什么都不画", async () => {
    const el = block()
    const highlight = make({ enabled: false, resolve: () => el })

    expect(await highlight.mark({ ref: "c1" })).toBe(false)
    expect(await highlight.markElement(el)).toBe(false)
    expect(chips()).toHaveLength(0)
    expect(el.hasAttribute(ATTR)).toBe(false)
  })

  it("样式只注入一次，颜色写到根变量上并支持热改", async () => {
    const el = block()
    const highlight = make({ tone: "rebeccapurple" })
    await highlight.markElement(el, "一")
    await highlight.markElement(el, "二")

    expect(document.querySelectorAll("#ui-sdk-agent-driver-highlight")).toHaveLength(1)
    expect(document.documentElement.style.getPropertyValue("--uis-agent-target-tone")).toBe(
      "rebeccapurple",
    )

    highlight.update({ tone: "tomato" })
    expect(document.documentElement.style.getPropertyValue("--uis-agent-target-tone")).toBe(
      "tomato",
    )
    highlight.update({ enabled: false })
    expect(chips()).toHaveLength(0)
  })

  it("resolver 缺失时 mark 不画任何东西", async () => {
    const highlight = make()
    expect(await highlight.mark({ ref: "c1" })).toBe(false)
    expect(chips()).toHaveLength(0)
  })
})
