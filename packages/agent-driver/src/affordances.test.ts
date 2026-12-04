import { afterEach, describe, expect, it } from "vitest"
import { createAffordances } from "./affordances"
import type { DriverState, StateListener } from "./types"

function stateSource() {
  let listener: StateListener | null = null
  return {
    subscribe(next: StateListener) {
      listener = next
      return () => {
        listener = null
      }
    },
    emit(state: DriverState) {
      listener?.(state)
    },
  }
}

const snapshot = (patch: Partial<DriverState> = {}): DriverState => ({
  phase: "busy",
  task: null,
  depth: 0,
  run: null,
  waiting: null,
  revision: 1,
  ...patch,
})

const frame = () => document.querySelector<HTMLElement>(".uis-agent-frame")
const badgeText = () => frame()?.querySelector(".uis-agent-badge")?.textContent
const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

afterEach(() => {
  for (const node of document.querySelectorAll(".uis-agent-frame")) {
    node.remove()
  }
})

describe("affordances", () => {
  it("mount 创建一层不进无障碍树的顶层元素", () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()

    const el = frame()
    expect(el).not.toBeNull()
    expect(el?.getAttribute("aria-hidden")).toBe("true")
    expect(el?.getAttribute("popover")).toBe("manual")
    expect(el?.dataset.state).toBe("off")

    aff.unmount()
    expect(frame()).toBeNull()
  })

  it("跟着状态亮、换色等待、再收掉", async () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()
    const source = stateSource()
    aff.follow(source)

    source.emit(snapshot({ phase: "busy" }))
    expect(frame()?.dataset.state).toBe("on")

    source.emit(snapshot({ phase: "waiting" }))
    expect(frame()?.dataset.state).toBe("waiting")

    source.emit(snapshot({ phase: "idle" }))
    await tick(10)
    expect(frame()?.dataset.state).toBe("off")

    aff.unmount()
  })

  it("任务 label 与进度写进角标", () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()
    const source = stateSource()
    aff.follow(source)

    source.emit(
      snapshot({
        task: { id: "t1", label: "添加角色并绑定用户", ageMs: 0, acts: 0 },
        run: { id: "r1", steps: 3, step: 2, ageMs: 0 },
      }),
    )

    expect(badgeText()).toBe("agent：添加角色并绑定用户 · 2/3")

    aff.unmount()
  })

  it("角标文案可整组替换", () => {
    const aff = createAffordances({
      minOnMs: 0,
      idleMs: 0,
      badge: { busy: "AI 正在操作", task: "任务 {label}" },
    })
    aff.mount()
    const source = stateSource()
    aff.follow(source)

    source.emit(snapshot())
    expect(badgeText()).toBe("AI 正在操作")

    source.emit(snapshot({ task: { id: "t1", label: "加人", ageMs: 0, acts: 0 } }))
    expect(badgeText()).toBe("任务 加人")

    aff.unmount()
  })

  it("enabled: false 时一个节点都不建", () => {
    const aff = createAffordances({ enabled: false })
    aff.mount()
    const source = stateSource()
    aff.follow(source)
    source.emit(snapshot())

    expect(frame()).toBeNull()
  })

  it("update 改颜色后立刻生效，也能整个关掉", () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()

    aff.update({ tone: "#ff0000", waitingTone: "#00ff00" })
    expect(frame()?.style.getPropertyValue("--uis-agent-tone")).toBe("#ff0000")
    expect(frame()?.style.getPropertyValue("--uis-agent-wait-tone")).toBe("#00ff00")

    aff.setEnabled(false)
    expect(frame()?.dataset.state).toBe("off")
  })

  it("最短点亮时间没到就不收", async () => {
    const aff = createAffordances({ minOnMs: 80, idleMs: 0 })
    aff.mount()
    const source = stateSource()
    aff.follow(source)

    source.emit(snapshot({ phase: "busy" }))
    source.emit(snapshot({ phase: "idle" }))
    expect(frame()?.dataset.state).toBe("on")

    await tick(120)
    expect(frame()?.dataset.state).toBe("off")

    aff.unmount()
  })

  it("follow 返回的退订函数生效", () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()
    const source = stateSource()
    const off = aff.follow(source)
    off()

    source.emit(snapshot({ phase: "busy" }))
    expect(frame()?.dataset.state).toBe("off")
  })

  it("mount 两次不会建出两层", () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()
    aff.mount()

    expect(document.querySelectorAll(".uis-agent-frame")).toHaveLength(1)
    aff.unmount()
  })

  it("任务/一轮还在进行时，闲置计时器不收灯", async () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 20 })
    aff.mount()
    const source = stateSource()
    aff.follow(source)

    source.emit(
      snapshot({ phase: "busy", task: { id: "t1", label: "", ageMs: 0, acts: 0 } }),
    )
    expect(frame()?.dataset.state).toBe("on")

    // 超过 idleMs 与 minOnMs，且状态没有再变化：任务还开着，灯必须还在
    await tick(120)
    expect(frame()?.dataset.state).toBe("on")

    source.emit(snapshot({ phase: "idle" }))
    await tick(30)
    expect(frame()?.dataset.state).toBe("off")

    aff.unmount()
  })

  it("作为 popover 时抹掉 UA 默认外观，轮廓才是整屏", () => {
    const aff = createAffordances({ minOnMs: 0, idleMs: 0 })
    aff.mount()

    const css = document.getElementById("ui-sdk-agent-driver-affordances")?.textContent ?? ""
    // UA 会给 [popover] 加 margin:auto + fit-content + border + padding，
    // 不覆盖的话 inset:0 会缩成居中的小块，整屏呼吸就“看不见”了
    expect(css).toContain("margin: 0")
    expect(css).toContain("padding: 0")
    expect(css).toContain("border: 0")
    expect(css).toContain("width: auto")
    expect(css).toContain("overflow: hidden")

    aff.unmount()
  })
})
