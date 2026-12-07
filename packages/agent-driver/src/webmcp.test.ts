import { describe, expect, it, vi } from "vitest"
import { registerWebMcpTools } from "./webmcp"
import type { DriverAgent, WebMcpToolHost } from "./types"

function fakeAgent() {
  const calls: { snapshot: number; query: unknown[]; act: unknown[] } = {
    snapshot: 0,
    query: [],
    act: [],
  }

  const agent = {
    snapshot() {
      calls.snapshot += 1
      return [{ ref: "c1", component: "input", label: "姓名", value: "" }]
    },
    async query(input: unknown) {
      calls.query.push(input)
      return []
    },
    async act(input: unknown, options?: unknown) {
      calls.act.push({ input, options })
      return { ok: true, steps: [] }
    },
    subscribe: () => () => {},
    tools: [],
  } as unknown as DriverAgent

  return { agent, calls }
}

function fakeHost() {
  const tools: { name: string; annotations?: Record<string, boolean>; execute: Function }[] = []
  const signals: AbortSignal[] = []

  const context: WebMcpToolHost = {
    registerTool(tool: unknown, options: { signal: AbortSignal }) {
      tools.push(tool as (typeof tools)[number])
      signals.push(options.signal)
    },
  }

  return { context, tools, signals }
}

describe("webmcp", () => {
  it("宿主没有 modelContext 时是空操作", () => {
    const { agent } = fakeAgent()
    const dispose = registerWebMcpTools(agent, { context: null })

    expect(typeof dispose).toBe("function")
    expect(() => dispose()).not.toThrow()
  })

  it("注册三个工具，并标出只读 / 不可信 / 有副作用", () => {
    const { agent } = fakeAgent()
    const host = fakeHost()
    registerWebMcpTools(agent, { context: host.context })

    expect(host.tools.map((tool) => tool.name).sort()).toEqual(["act", "query", "snapshot"])
    const byName = Object.fromEntries(host.tools.map((tool) => [tool.name, tool]))
    expect(byName.snapshot.annotations).toMatchObject({ readOnlyHint: true })
    expect(byName.act.annotations).toMatchObject({ consequentialHint: true })
    expect(byName.query.annotations).toMatchObject({ untrustedContentHint: true })
  })

  it("execute 直接走 driver：act 带 source=custom，结果原样返回", async () => {
    const { agent, calls } = fakeAgent()
    const host = fakeHost()
    registerWebMcpTools(agent, { context: host.context })

    const byName = Object.fromEntries(host.tools.map((tool) => [tool.name, tool]))

    await expect(byName.snapshot.execute({})).resolves.toEqual([
      { ref: "c1", component: "input", label: "姓名", value: "" },
    ])

    await byName.query.execute({ text: "姓名" })
    expect(calls.query).toEqual([{ text: "姓名" }])

    const result = await byName.act.execute({ steps: [] })
    expect(result).toEqual({ ok: true, steps: [] })
    expect(calls.act[0]).toEqual({
      input: { steps: [] },
      options: { source: "custom" },
    })
  })

  it("execute 抛错时按失败形状返回，而不是把异常丢给浏览器", async () => {
    const { agent } = fakeAgent()
    agent.act = (async () => {
      throw new Error("页面没有这个组件")
    }) as DriverAgent["act"]
    agent.query = (async () => {
      throw new Error("查询失败")
    }) as DriverAgent["query"]

    const host = fakeHost()
    registerWebMcpTools(agent, { context: host.context })
    const byName = Object.fromEntries(host.tools.map((tool) => [tool.name, tool]))

    await expect(byName.act.execute({ steps: [] })).resolves.toEqual({
      ok: false,
      error: { step: 0, message: "页面没有这个组件" },
    })
    await expect(byName.query.execute({ text: "x" })).resolves.toEqual({
      error: "查询失败",
    })
  })

  it("某个工具被拒绝不影响其余注册，并回调 onError", async () => {
    const onError = vi.fn()
    const registered: string[] = []
    const context: WebMcpToolHost = {
      registerTool(tool: unknown) {
        const name = (tool as { name: string }).name
        if (name === "query") {
          return Promise.reject(new Error("权限弹窗被拒"))
        }
        registered.push(name)
      },
    }

    registerWebMcpTools(fakeAgent().agent, { context, onError })
    await new Promise((done) => setTimeout(done, 0))

    expect(registered).toEqual(["act", "snapshot"])
    expect(onError).toHaveBeenCalledWith(expect.any(Error), "query")
  })

  it("dispose 与外部 signal 都会 abort 传给宿主的 signal", () => {
    const first = fakeHost()
    const dispose = registerWebMcpTools(fakeAgent().agent, { context: first.context })
    expect(first.signals.every((signal) => !signal.aborted)).toBe(true)
    dispose()
    expect(first.signals.every((signal) => signal.aborted)).toBe(true)

    const second = fakeHost()
    const controller = new AbortController()
    registerWebMcpTools(fakeAgent().agent, { context: second.context, signal: controller.signal })
    controller.abort()
    expect(second.signals.every((signal) => signal.aborted)).toBe(true)
  })
})
