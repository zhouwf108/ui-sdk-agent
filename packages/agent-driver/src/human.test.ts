import { describe, expect, it } from "vitest"
import { createHumanScope } from "./human"

const pause = () => new Promise((done) => setTimeout(done, 0))

describe("createHumanScope", () => {
  it("run 期间 active，结束后归零", async () => {
    const human = createHumanScope()
    expect(human.active).toBe(false)

    const result = await human.run(async () => {
      expect(human.active).toBe(true)
      return "done"
    })

    expect(result).toBe("done")
    expect(human.active).toBe(false)
  })

  it("嵌套时按计数恢复，内层结束不会提前关掉外层", async () => {
    const human = createHumanScope()

    await human.run(async () => {
      await human.run(async () => {
        expect(human.active).toBe(true)
      })
      expect(human.active).toBe(true)
    })

    expect(human.active).toBe(false)
  })

  it("Promise 拒绝后仍然归零", async () => {
    const human = createHumanScope()

    await expect(
      human.run(async () => {
        throw new Error("boom")
      }),
    ).rejects.toThrow("boom")

    expect(human.active).toBe(false)
  })

  it("同步抛错也归零，异常照常抛给调用方", () => {
    const human = createHumanScope()

    expect(() =>
      human.run(() => {
        throw new Error("sync boom")
      }),
    ).toThrow("sync boom")

    expect(human.active).toBe(false)
  })

  it("并发的两段互不影响", async () => {
    const human = createHumanScope()

    await Promise.all([
      human.run(async () => {
        await pause()
        expect(human.active).toBe(true)
      }),
      human.run(async () => {
        expect(human.active).toBe(true)
      }),
    ])

    expect(human.active).toBe(false)
  })
})
