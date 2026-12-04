import { describe, expect, it } from "vitest"
import { buildDriver } from "./driver"
import type { CoreAllow, AgentFactory } from "./core-adapter"
import type { AgentComponent } from "./types"

type Change = Record<string, unknown>

function fakeCore() {
  const components: AgentComponent[] = [
    { ref: "c1", component: "select", label: "角色筛选", value: "全部", actions: ["setValue"] },
  ]
  const listeners = new Set<(change: Change) => void>()
  let allow: CoreAllow | null = null

  const agent = {
    snapshot: () => components.map((component) => ({ ...component })),
    query: async () => components,
    act: async () => ({ ok: true, appeared: [], values: {}, steps: [] }),
    subscribe: (listener: (change: Change) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    tools: [] as const,
  }

  return {
    components,
    set(ref: string, patch: Partial<AgentComponent>) {
      const component = components.find((entry) => entry.ref === ref)
      if (component) {
        Object.assign(component, patch)
      }
    },
    add(component: AgentComponent) {
      components.push(component)
    },
    emit(change: Change) {
      for (const listener of listeners) {
        listener(change)
      }
    },
    factory: ((hook: CoreAllow) => {
      allow = hook
      return agent as never
    }) as AgentFactory,
    get allow() {
      return allow
    },
  }
}

const later = (ms: number, run: () => void) =>
  new Promise<void>((resolve) => {
    setTimeout(() => {
      run()
      resolve()
    }, ms)
  })

describe("wait", () => {
  it("appear：等组件出现，返回命中的那一个", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const pending = driver.wait({ kind: "appear", ref: "创建" }, { timeoutMs: 500, intervalMs: 10 })

    await later(30, () => core.add({ ref: "c2", component: "button", label: "创建", actions: ["press"] }))

    const result = await pending
    expect(result.matched?.ref).toBe("c2")
    expect(result.elapsedMs).toBeGreaterThanOrEqual(20)
  })

  it("disappear：等组件消失", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const pending = driver.wait({ kind: "disappear", ref: "角色筛选" }, { timeoutMs: 500, intervalMs: 10 })

    await later(20, () => {
      core.components.length = 0
    })

    await expect(pending).resolves.toMatchObject({ matched: null })
  })

  it("value：等值变成期望值", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const pending = driver.wait({ kind: "value", ref: "角色筛选", equals: "编辑" }, { timeoutMs: 500, intervalMs: 10 })

    await later(20, () => core.set("c1", { value: "编辑" }))

    const result = await pending
    expect(result.matched?.value).toBe("编辑")
  })

  it("action：等按钮变为可用", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const pending = driver.wait({ kind: "action", ref: "保存", action: "press" }, { timeoutMs: 500, intervalMs: 10 })

    await later(20, () => {
      core.add({ ref: "c3", component: "button", label: "保存", actions: [] })
    })
    await later(50, () => core.set("c3", { actions: ["press"] }))

    const result = await pending
    expect(result.matched?.label).toBe("保存")
  })

  it("text：等提示文字出现", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const pending = driver.wait({ kind: "text", text: "保存成功" }, { timeoutMs: 500, intervalMs: 10 })

    await later(20, () =>
      core.add({ ref: "c4", component: "toast", text: ["保存成功"], actions: [] }),
    )

    const result = await pending
    expect(result.matched?.ref).toBe("c4")
  })

  it("change：等一次指定来源的变更", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const pending = driver.wait(
      { kind: "change", ref: "c1", key: "value", source: "agent" },
      { timeoutMs: 500, intervalMs: 10 },
    )

    await later(20, () => core.emit({ ref: "c1", key: "value", source: "agent", value: "编辑" }))

    await expect(pending).resolves.toMatchObject({ condition: { kind: "change" } })
  })

  it("quiet：页面安静够久才返回", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const started = Date.now()
    const pending = driver.wait({ kind: "quiet", ms: 120 }, { timeoutMs: 800, intervalMs: 10 })

    await later(20, () => core.emit({ ref: "c1", key: "value", source: "agent" }))

    const result = await pending
    expect(Date.now() - started).toBeGreaterThanOrEqual(130)
    expect(result.elapsedMs).toBeGreaterThanOrEqual(130)
  })

  it("超时抛 timeout，而不是返回 false", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)

    await expect(
      driver.wait({ kind: "appear", ref: "永远不会出现" }, { timeoutMs: 80, intervalMs: 10 }),
    ).rejects.toMatchObject({ code: "timeout" })
  })

  it("signal 取消抛 refused", async () => {
    const core = fakeCore()
    const driver = buildDriver({}, core.factory)
    const controller = new AbortController()
    const pending = driver.wait(
      { kind: "appear", ref: "永远" },
      { timeoutMs: 500, intervalMs: 10, signal: controller.signal },
    )

    await later(20, () => controller.abort())

    await expect(pending).rejects.toMatchObject({ code: "refused" })
  })
})
