import { describe, expect, it, vi } from "vitest"
import { createConfirmBroker } from "./confirm"

type Question = { sentence: string }

const question = (sentence = "将新增一名用户"): Question => ({ sentence })

describe("confirm broker", () => {
  it("默认不就绪：没人能回答时立刻拒绝", async () => {
    const broker = createConfirmBroker<Question>()
    expect(broker.ready).toBe(false)
    expect(await broker.ask(question())).toBe(false)
    expect(broker.pending).toBeNull()
  })

  it("宿主就绪后把问题交给订阅者，答案回到调用方", async () => {
    const broker = createConfirmBroker<Question>()
    const seen: (Question | null)[] = []
    broker.subscribe((pending) => seen.push(pending))
    broker.setReady(true)

    const answer = broker.ask(question("删除用户"))
    expect(broker.pending?.sentence).toBe("删除用户")

    broker.answer(true)

    expect(await answer).toBe(true)
    expect(broker.pending).toBeNull()
    expect(seen.map((item) => item?.sentence ?? null)).toEqual(["删除用户", null])
  })

  it("拒绝同样收尾", async () => {
    const broker = createConfirmBroker<Question>({ ready: true })
    const answer = broker.ask(question())
    broker.answer(false)

    expect(await answer).toBe(false)
    expect(broker.pending).toBeNull()
  })

  it("单飞：同时只能有一个问题，后来的直接拒绝", async () => {
    const broker = createConfirmBroker<Question>({ ready: true })
    const first = broker.ask(question("第一件"))

    expect(await broker.ask(question("第二件"))).toBe(false)
    expect(broker.pending?.sentence).toBe("第一件")

    broker.answer(true)
    expect(await first).toBe(true)
  })

  it("调用方 abort 时按拒绝收尾，之后回答无效", async () => {
    const broker = createConfirmBroker<Question>({ ready: true })
    const controller = new AbortController()
    const answer = broker.ask(question(), controller.signal)

    controller.abort()

    expect(await answer).toBe(false)
    expect(broker.pending).toBeNull()
    broker.answer(true)
    expect(broker.pending).toBeNull()
  })

  it("已经 abort 的 signal 不会点亮问题", async () => {
    const broker = createConfirmBroker<Question>({ ready: true })
    const controller = new AbortController()
    controller.abort()

    expect(await broker.ask(question(), controller.signal)).toBe(false)
    expect(broker.pending).toBeNull()
  })

  it("宿主卸载：在等的问题按拒绝收尾，不留下挂起的 Promise", async () => {
    const broker = createConfirmBroker<Question>()
    broker.setReady(true)
    const answer = broker.ask(question())

    broker.setReady(false)

    expect(await answer).toBe(false)
    expect(broker.pending).toBeNull()
    expect(broker.ready).toBe(false)
  })

  it("订阅可以退订", () => {
    const broker = createConfirmBroker<Question>({ ready: true })
    const listener = vi.fn()
    const off = broker.subscribe(listener)
    off()

    broker.ask(question())
    expect(listener).not.toHaveBeenCalled()
  })

  it("reset 清掉残留，但不改变 ready", async () => {
    const broker = createConfirmBroker<Question>({ ready: true })
    void broker.ask(question())

    broker.reset()

    expect(broker.pending).toBeNull()
    expect(broker.ready).toBe(true)
  })
})
