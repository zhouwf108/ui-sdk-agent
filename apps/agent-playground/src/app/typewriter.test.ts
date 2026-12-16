/**
 * 打字机自测：这一步只改"显示节奏"，所以测的也就是节奏本身。
 *
 * 为什么值得单独测：`revealStep` 里有两个容易写错的地方 —— 单帧不足 1 字时会永远吐不出来
 * （往下取整成 0），以及积压很多时如果还按常速走会越落越远。两条都在下面钉住。
 */
import { describe, expect, it } from "vitest"
import { revealStep, useTypewriter } from "./typewriter"
import type { TypingTail } from "./typewriter"

describe("revealStep", () => {
  it("单帧不够一个字也要吐一个字，否则永远停在原地", () => {
    // 40 字/秒 × 16ms ≈ 0.64 字，四舍五入是 1，但往下取整就是 0。
    expect(revealStep(10, 16)).toBeGreaterThanOrEqual(1)
    expect(revealStep(10, 1)).toBe(1)
  })

  it("积压很多时提速追赶，但一次不超过积压量", () => {
    const fast = revealStep(500, 100)
    const slow = revealStep(20, 100)
    expect(fast).toBeGreaterThan(slow)
    expect(revealStep(3, 1000)).toBe(3)
  })

  it("没有积压就不动", () => {
    expect(revealStep(0, 16)).toBe(0)
    expect(revealStep(-5, 16)).toBe(0)
  })
})

describe("useTypewriter", () => {
  const tail = (key: string, length: number): TypingTail => ({ key, turnId: key.split("#")[0], length })

  it("逐帧把一段字吐完，追平后停住", () => {
    let current: TypingTail | null = tail("t1#0", 40)
    const typing = useTypewriter(() => current)

    typing.advance(16)
    expect(typing.shown.value).toBeGreaterThan(0)
    expect(typing.shown.value).toBeLessThan(40)
    expect(typing.isRevealing("t1")).toBe(true)

    // 一路推到追平：不会超过总长度。
    for (let i = 0; i < 200; i += 1) typing.advance(16)
    expect(typing.shown.value).toBe(40)
    expect(typing.isRevealing("t1")).toBe(false)

    // 上游又来了新字：长度变长，打字机接着往前追。
    current = tail("t1#0", 60)
    typing.advance(16)
    expect(typing.isRevealing("t1")).toBe(true)
  })

  it("只有正在打的那一段被截断，其它段原样返回", () => {
    const typing = useTypewriter(() => tail("t1#0", 20))
    typing.advance(16)

    expect(typing.textOf("t1#0", "一二三四五六七八九十").length).toBeLessThan(10)
    // 换了段（比如界面之后的新一段）就是完整显示，等它自己从 0 开始追。
    expect(typing.textOf("t1#2", "另一段")).toBe("另一段")
  })

  it("换段会把进度清零，不会把上一段的字数带过来", () => {
    let current: TypingTail | null = tail("t1#0", 40)
    const typing = useTypewriter(() => current)
    for (let i = 0; i < 200; i += 1) typing.advance(16)
    expect(typing.shown.value).toBe(40)

    current = tail("t1#2", 30)
    typing.advance(16)
    expect(typing.shown.value).toBeLessThan(30)
    expect(typing.key.value).toBe("t1#2")
  })

  it("这一轮结束（没有在生成的那段）时全部按完整显示", () => {
    const typing = useTypewriter(() => null)
    typing.advance(16)
    expect(typing.textOf("t1#0", "整段话")).toBe("整段话")
    expect(typing.isRevealing("t1")).toBe(false)
  })
})
