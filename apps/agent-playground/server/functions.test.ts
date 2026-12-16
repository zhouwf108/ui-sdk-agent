// @vitest-environment node
/**
 * agent 函数的入参形状：**协议原文**的 `callAgentFunction` 信封体。
 *
 * 这一条单独测，是因为它在实现里被踩过一次：渲染器的出站消息已经被 `@ui-sdk-a2ui/core`
 * 归一成 `{ name, args }`，若服务端也照那个形状读 `@call`，函数名永远是空，按钮点了只会得到
 * `UNKNOWN_FUNCTION (空)`。宿主侧必须用 `toWireMessage()` 还原成协议原文再转发。
 */
import { describe, expect, it } from "vitest"
import { runAgentFunction } from "./functions.mjs"

const call = (body: Record<string, unknown>) => runAgentFunction({ surfaceId: "s-1", functionCallId: "f-1", ...body })

describe("agent 函数", () => {
  it("按协议原文的 callFunction 读函数名与参数", () => {
    const result = call({ callFunction: { "@call": "queryBudget", args: { city: "上海" } } })

    expect(result.error).toBeUndefined()
    expect(result.value).toMatchObject({ city: "上海", currency: "CNY" })
    const budget = result.value as Record<string, number>
    expect(budget.total).toBeGreaterThan(0)
    expect(budget.available).toBe(budget.total - budget.used)
  })

  it("同一个城市永远同样的数字（截图与对比要能复现）", () => {
    const first = call({ callFunction: { "@call": "queryBudget", args: { city: "上海" } } })
    const second = call({ callFunction: { "@call": "queryBudget", args: { city: "上海" } } })
    const other = call({ callFunction: { "@call": "queryBudget", args: { city: "成都" } } })

    expect(first.value).toEqual(second.value)
    expect(first.value).not.toEqual(other.value)
  })

  it("参数缺省也不炸", () => {
    expect(call({ callFunction: { "@call": "queryBudget" } }).value).toMatchObject({ city: "未指定" })
    expect(call({ callFunction: { "@call": "queryBudget", args: { city: "  " } } }).value).toMatchObject({
      city: "未指定",
    })
  })

  it("不认识的函数回 UNKNOWN_FUNCTION，不抛", () => {
    const result = call({ callFunction: { "@call": "noSuchFunction" } })
    expect(result.value).toBeUndefined()
    expect(result.error).toMatchObject({ code: "UNKNOWN_FUNCTION" })
    expect(result.error?.message).toContain("noSuchFunction")
  })

  it("信封体缺字段时，报错里点名是空的", () => {
    expect(runAgentFunction(undefined).error?.message).toContain("(空)")
    expect(runAgentFunction({}).error?.code).toBe("UNKNOWN_FUNCTION")
  })
})
