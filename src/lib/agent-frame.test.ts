import { afterEach, beforeEach, expect, test, vi } from "vitest"
import {
  agentBusy,
  agentFrameState,
  agentIdle,
  agentRunEnd,
  agentRunStart,
  agentStep,
  agentTaskEnd,
  agentTaskStart,
  agentTaskStatus,
  agentWaiting,
} from "./agent-frame"

function frames(): NodeListOf<Element> {
  return document.querySelectorAll(".agent-frame")
}

beforeEach(() => {
  document.body.innerHTML = ""
  agentTaskEnd()
  agentIdle()
  vi.useFakeTimers()
})

afterEach(() => {
  agentTaskEnd()
  agentIdle()
  vi.useRealTimers()
  document.body.innerHTML = ""
})

test("agent 一动就亮，只创建一个整屏边框，并带上角标", () => {
  expect(agentFrameState()).toBe("absent")

  agentBusy()
  agentBusy()

  expect(frames()).toHaveLength(1)
  expect(agentFrameState()).toBe("on")
  expect(frames()[0].getAttribute("aria-hidden")).toBe("true")
  expect(frames()[0].querySelector(".agent-frame-badge")?.textContent).toBe(
    "agent 正在操作此页面",
  )
  // 呼吸是作用在发光层上的，不是父层的开合
  expect(frames()[0].querySelector(".agent-frame-glow")).not.toBeNull()
})

test("亮起后至少维持 1.5s，三两步的短操作也看得见", () => {
  agentBusy()

  vi.advanceTimersByTime(1400)
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(200)
  expect(agentFrameState()).toBe("off")
})

test("长操作里，最后一步之后闲置 1s 才收", () => {
  agentBusy()
  // 模拟连续步骤：每 300ms 来一步
  for (let i = 0; i < 8; i++) {
    vi.advanceTimersByTime(300)
    agentBusy()
  }
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(900)
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(200)
  expect(agentFrameState()).toBe("off")
})

test("等人确认时光不灭，换成等待状态且不被闲置计时收掉", () => {
  agentBusy()
  agentWaiting()

  expect(agentFrameState()).toBe("waiting")
  expect(frames()[0].querySelector(".agent-frame-badge")?.textContent).toBe("等待你确认")

  // 人可能要想很久，这段时间不能自己安静下来
  vi.advanceTimersByTime(10000)
  expect(agentFrameState()).toBe("waiting")

  // 人点了允许：换回正常色，agent 接着干
  agentBusy()
  expect(agentFrameState()).toBe("on")
  expect(frames()[0].querySelector(".agent-frame-badge")?.textContent).toBe(
    "agent 正在操作此页面",
  )
})

test("拒绝或取消时立刻收，不用等最短显示时间", () => {
  agentBusy()
  agentWaiting()
  agentIdle()

  expect(agentFrameState()).toBe("off")

  // 下一轮开始时还能亮回来
  agentBusy()
  expect(agentFrameState()).toBe("on")
})

test("换路由后重进也能复用同一个元素", () => {
  agentBusy()
  const first = frames()[0]
  agentIdle()

  agentBusy()

  expect(frames()).toHaveLength(1)
  expect(frames()[0]).toBe(first)
})

test("一轮操作有明确的开始与结束：中途停顿不闪，返回时立刻收", () => {
  agentRunStart(3)
  agentStep()

  // 两步之间 agent 想了 2.5 秒，闲置计时器不该把光收掉
  vi.advanceTimersByTime(2500)
  expect(agentFrameState()).toBe("on")

  agentStep()
  agentStep()
  expect(frames()[0].querySelector(".agent-frame-badge")?.textContent).toBe(
    "agent 正在操作此页面 · 3/3",
  )

  // act 返回：已经过了最短显示时间，当场收
  agentRunEnd()
  expect(agentFrameState()).toBe("off")
})

test("很短的一轮也亮满 1.5s 再收，不会闪一下就没", () => {
  agentRunStart(1)
  agentStep()

  vi.advanceTimersByTime(300)
  agentRunEnd()
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(1100)
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(200)
  expect(agentFrameState()).toBe("off")
})

test("嵌套/并发的轮次：只剩最后一轮结束才收", () => {
  agentRunStart(1)
  agentRunStart(1)

  agentRunEnd()
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(2000)
  agentRunEnd()
  expect(agentFrameState()).toBe("off")
})

test("换路由（agentIdle）不会打断正在进行的一轮", () => {
  agentRunStart(2)
  agentStep()

  // router.afterEach 会顺手调 agentIdle，但这一轮还没跑完
  agentIdle()
  expect(agentFrameState()).toBe("on")

  vi.advanceTimersByTime(1600)
  agentRunEnd()
  expect(agentFrameState()).toBe("off")
})

test("新的一轮重新从 0 数步数，拿不到总数时不显示进度", () => {
  agentRunStart(2)
  agentStep()
  agentRunEnd()

  agentRunStart(0)
  agentStep()

  expect(frames()[0].querySelector(".agent-frame-badge")?.textContent).toBe(
    "agent 正在操作此页面",
  )

  agentRunEnd()
})

test("任务作用域：两次 act 之间不落灯，任务结束才收", () => {
  agentTaskStart()

  agentRunStart(2)
  agentStep()
  vi.advanceTimersByTime(2000)
  agentRunEnd()

  // 这一轮做完了，但任务还开着：灯留着，进度归零等下一轮
  expect(agentFrameState()).toBe("on")
  expect(frames()[0].querySelector(".agent-frame-badge")?.textContent).toBe(
    "agent 正在操作此页面",
  )

  // agent 在想下一步，中间空 6 秒也不灭
  vi.advanceTimersByTime(6000)
  expect(agentFrameState()).toBe("on")

  agentRunStart(1)
  agentStep()
  agentRunEnd()
  expect(agentFrameState()).toBe("on")

  agentTaskEnd()
  expect(agentFrameState()).toBe("off")
})

test("任务里换路由（agentIdle）也不打断", () => {
  agentTaskStart()
  agentRunStart(1)
  agentStep()
  agentRunEnd()

  agentIdle() // router.afterEach 会这么干
  expect(agentFrameState()).toBe("on")

  agentTaskEnd()
  vi.advanceTimersByTime(1600)
  expect(agentFrameState()).toBe("off")
})

test("任务开着却一直没动静，120 秒后自动收", () => {
  agentTaskStart()

  vi.advanceTimersByTime(121000)
  expect(agentFrameState()).toBe("off")
})

test("有弹层后进顶层时，等一帧再把自己抬回最上面", () => {
  agentBusy()
  const frame = frames()[0] as HTMLElement & {
    showPopover?: () => void
    hidePopover?: () => void
    matches: (selector: string) => boolean
  }
  const show = vi.fn()
  const hide = vi.fn()
  frame.showPopover = show
  frame.hidePopover = hide
  // jsdom 不认 :popover-open，按"当前没入层"处理
  frame.matches = ((selector: string) =>
    selector === ":popover-open" ? false : false) as typeof frame.matches

  const toggle = (target: Element, newState: string) => {
    const event = new Event("toggle")
    Object.defineProperty(event, "newState", { value: newState })
    target.dispatchEvent(event)
  }

  const backdrop = document.createElement("div")
  document.body.appendChild(backdrop)

  // 遮罩入层：不立刻抬，等一帧——对话框往往紧接着也入层，最后一次抬的才是自己
  toggle(backdrop, "open")
  expect(show).not.toHaveBeenCalled()
  vi.advanceTimersByTime(20)
  expect(show).toHaveBeenCalledTimes(1)
  expect(hide).not.toHaveBeenCalled()

  // 自己 raiseToTop 里的 hide/show 也会派发 toggle，不能自己抬自己
  toggle(frame, "open")
  vi.advanceTimersByTime(20)
  expect(show).toHaveBeenCalledTimes(1)

  // 关闭弹层不是「新弹层来了」
  toggle(backdrop, "closed")
  vi.advanceTimersByTime(20)
  expect(show).toHaveBeenCalledTimes(1)
})

test("任务带 label 时角标说人话，状态可读", () => {
  agentTaskStart("添加角色并绑定用户")

  const badge = () => frames()[0].querySelector(".agent-frame-badge")?.textContent
  expect(badge()).toBe("agent：添加角色并绑定用户")

  agentRunStart(3)
  agentStep()
  expect(badge()).toBe("agent：添加角色并绑定用户 · 1/3")

  const status = agentTaskStatus()
  expect(status.open).toBe(true)
  expect(status.label).toBe("添加角色并绑定用户")
  expect(status.depth).toBe(1)
  expect(status.since).toBe(0)

  vi.advanceTimersByTime(3000)
  expect(agentTaskStatus().since).toBe(3)

  agentRunEnd()
  agentTaskEnd()
  expect(agentTaskStatus()).toEqual({ open: false, label: "", depth: 0, since: 0 })

  // 任务结束后 label 不会留到下一次操作
  agentRunStart(0)
  expect(badge()).toBe("agent 正在操作此页面")
  agentRunEnd()
})
