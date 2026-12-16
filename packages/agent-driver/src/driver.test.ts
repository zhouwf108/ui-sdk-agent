import { describe, expect, it, vi } from "vitest"
import { buildDriver } from "./driver"
import { DriverError } from "./errors"
import type { AgentAction, AgentComponent, DriverOptions } from "./types"
import type { AgentFactory, CoreAllow } from "./core-adapter"

type FakeStep = { ref: string; action: string; args?: unknown[] }

function fakeCore() {
  const components: AgentComponent[] = [
    { ref: "c1", component: "select", label: "角色筛选", value: "全部", actions: ["setValue"] },
    { ref: "c2", component: "button", label: "创建", actions: ["press"] },
    { ref: "c3", component: "button", label: "删除", confirm: "将删除该用户", actions: ["press"] },
  ]
  const listeners = new Set<(change: Record<string, unknown>) => void>()
  const applied: AgentAction[] = []
  let allow: CoreAllow | undefined

  const agent = {
    snapshot: () => components.map((component) => ({ ...component })),
    query: async () => components,
    act: async (input: { steps: FakeStep[] }) => {
      const steps: { step: number; ref: string }[] = []
      for (let index = 0; index < input.steps.length; index += 1) {
        const step = input.steps[index]
        const component = components.find(
          (entry) => entry.ref === step.ref || entry.label === step.ref,
        )
        if (!component) {
          return {
            ok: false,
            appeared: [],
            values: {},
            steps,
            error: { step: index, message: `no component ${step.ref}` },
          }
        }
        const action: AgentAction = {
          ref: component.ref,
          component: component.component,
          ...(component.label === undefined ? {} : { label: component.label }),
          action: step.action,
          args: step.args ?? [],
          ...(component.confirm === undefined ? {} : { confirm: component.confirm }),
        }
        const ok = allow ? await allow(action, { signal: new AbortController().signal }) : true
        if (!ok) {
          return {
            ok: false,
            appeared: [],
            values: {},
            steps,
            error: { step: index, message: "refused" },
          }
        }
        applied.push(action)
        steps.push({ step: index, ref: action.ref })
        for (const listener of listeners) {
          listener({
            ref: action.ref,
            component: action.component,
            key: "value",
            value: step.args?.[0],
            previous: undefined,
            reason: "agent",
            source: "agent",
          })
        }
      }
      return { ok: true, appeared: [], values: {}, steps }
    },
    subscribe: (listener: (change: Record<string, unknown>) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    tools: [] as const,
  }

  const factory: AgentFactory = (hook) => {
    allow = hook
    return agent as never
  }

  return { factory, applied }
}

function setup(options: DriverOptions = {}) {
  const core = fakeCore()
  const driver = buildDriver(options, core.factory)
  return { driver, core }
}

describe("createDriver / act", () => {
  it("默认策略放行不带 confirm 的步骤，并记下 decision", async () => {
    const { driver, core } = setup()
    const result = await driver.agent.act({
      steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }],
    })

    expect(result.ok).toBe(true)
    expect(core.applied).toHaveLength(1)
    expect(result.decisions[0]).toMatchObject({ verdict: "allow", by: "policy" })
    expect(driver.state.phase).toBe("idle")
  })

  it("策略 deny 时不执行，抛 denied 并带上步骤", async () => {
    const { driver, core } = setup({ policy: { classify: () => "deny" } })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "denied", step: { ref: "c2", action: "press" } })
    expect(core.applied).toHaveLength(0)
  })

  it("策略已 deny 时不再问 allow，注定失败的步骤不会先亮一下", async () => {
    const allow = vi.fn(async () => true)
    const { driver } = setup({ policy: { classify: () => "deny" }, allow })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "denied" })
    expect(allow).not.toHaveBeenCalled()
  })

  it("策略抛错按拒绝处理，不把异常漏给组件", async () => {
    const { driver } = setup({
      policy: {
        classify: () => {
          throw new Error("boom")
        },
      },
    })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "denied" })
  })

  it("onStep 每步回调一次并带上来源与序号；观察者抛错不影响执行", async () => {
    const seen: unknown[] = []
    const { driver, core } = setup({
      onStep: (step, context) => {
        seen.push({ ref: step.ref, action: step.action, ...context })
        throw new Error("observer boom")
      },
    })

    const result = await driver.agent.act(
      {
        steps: [
          { ref: "角色筛选", action: "setValue", args: ["编辑"] },
          { ref: "创建", action: "press" },
        ],
      },
      { source: "custom" },
    )

    expect(result.ok).toBe(true)
    expect(core.applied).toHaveLength(2)
    expect(seen).toEqual([
      { ref: "c1", action: "setValue", source: "custom", index: 1 },
      { ref: "c2", action: "press", source: "custom", index: 2 },
    ])
  })

  it("要确认但没人在场：needs-person，且不弹确认", async () => {    const confirm = vi.fn(async () => true)
    const { driver } = setup({ policy: { classify: () => "confirm" }, presence: () => false, confirm })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "needs-person" })
    expect(confirm).not.toHaveBeenCalled()
  })

  it("人点了允许：步骤执行，decision 记为 person", async () => {
    const confirm = vi.fn(async () => true)
    const { driver, core } = setup({ policy: { classify: () => "confirm" }, confirm })

    const result = await driver.agent.act({ steps: [{ ref: "创建", action: "press" }] })

    expect(core.applied).toHaveLength(1)
    expect(result.decisions[0]).toMatchObject({ verdict: "confirm", by: "person" })
    expect(driver.state.waiting).toBeNull()
  })

  it("人拒绝：refused", async () => {
    const { driver, core } = setup({
      policy: { classify: () => "confirm" },
      confirm: async () => false,
    })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "refused" })
    expect(core.applied).toHaveLength(0)
  })

  it("确认超时：timeout，不等满默认 5 分钟", async () => {
    const { driver } = setup({
      policy: { classify: () => "confirm" },
      confirm: () => new Promise<boolean>(() => {}),
      confirmTimeoutMs: 40,
    })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "timeout" })
  })

  it("ActOptions.confirmTimeout 覆盖这一次调用的确认上限", async () => {
    const { driver } = setup({
      policy: { classify: () => "confirm" },
      confirm: () => new Promise<boolean>(() => {}),
      confirmTimeoutMs: 60_000,
    })

    const started = Date.now()
    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }, { confirmTimeout: 30 }),
    ).rejects.toMatchObject({ code: "timeout" })
    // 构造期是 60s；只看「远快于它」就够，不必卡死具体毫秒。
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  it("确认处理器抛错按拒绝处理", async () => {
    const { driver } = setup({
      policy: { classify: () => "confirm" },
      confirm: async () => {
        throw new Error("nope")
      },
    })

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "refused" })
  })

  it("data-agent-confirm 的步骤默认走确认", async () => {
    const confirm = vi.fn(async () => true)
    const { driver, core } = setup({ confirm })

    const result = await driver.agent.act({ steps: [{ ref: "删除", action: "press" }] })

    expect(confirm).toHaveBeenCalledTimes(1)
    expect(result.decisions[0]).toMatchObject({ verdict: "confirm", by: "person" })
    expect(core.applied).toHaveLength(1)
  })

  it("入参不是 steps 时抛 invalid", async () => {
    const { driver } = setup()
    await expect(driver.agent.act({} as never)).rejects.toMatchObject({ code: "invalid" })
  })

  it("dispose 之后 act / wait 都抛 disposed", async () => {
    const { driver } = setup()
    driver.dispose()

    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).rejects.toMatchObject({ code: "disposed" })
    await expect(driver.wait({ kind: "quiet", ms: 10 })).rejects.toMatchObject({ code: "disposed" })
    expect(driver.state.phase).toBe("disposed")
  })
})

describe("task scope", () => {
  it("begin / end 维护 depth 与 acts", async () => {
    const { driver } = setup()
    const task = driver.task.begin("添加角色")
    expect(task.label).toBe("添加角色")
    expect(driver.state.task?.id).toBe(task.id)
    expect(driver.task.status()).toMatchObject({ open: true, depth: 1 })

    await driver.agent.act({ steps: [{ ref: "创建", action: "press" }] })
    const ended = driver.task.end()

    expect(ended.id).toBe(task.id)
    expect(ended.acts).toBe(1)
    expect(driver.state.task).toBeNull()
    expect(driver.state.phase).toBe("idle")
  })

  it("end 一个没开过的任务抛 invalid", () => {
    const { driver } = setup()
    expect(() => driver.task.end()).toThrowError(DriverError)
    try {
      driver.task.end()
    } catch (error) {
      expect((error as DriverError).code).toBe("invalid")
    }
  })

  it("run 形式在 body 抛错后仍然收尾", async () => {
    const { driver } = setup()

    await expect(
      driver.task.run("会失败的", async () => {
        throw new Error("boom")
      }),
    ).rejects.toThrow("boom")

    expect(driver.task.status().open).toBe(false)
    expect(driver.state.task).toBeNull()
  })

  it("scope.act 自动挂到当前任务上", async () => {
    const { driver } = setup()
    let taskId: string | undefined

    await driver.task.run("包着", async (scope) => {
      const result = await scope.act({ steps: [{ ref: "创建", action: "press" }] })
      taskId = result.taskId
    })

    expect(taskId).toBeDefined()
  })
})

describe("state", () => {
  it("订阅者能看到 busy → waiting → busy 的变化", async () => {
    const phases: string[] = []
    const { driver } = setup({
      policy: { classify: () => "confirm" },
      confirm: async () => true,
      notify: (state) => {
        if (phases[phases.length - 1] !== state.phase) {
          phases.push(state.phase)
        }
      },
    })

    await driver.agent.act({ steps: [{ ref: "创建", action: "press" }] })

    expect(phases).toContain("busy")
    expect(phases).toContain("waiting")
    expect(phases[phases.length - 1]).toBe("idle")
  })

  it("revision 只在内容真的变化时递增", async () => {
    const { driver } = setup()
    const before = driver.state.revision
    await driver.agent.act({ steps: [{ ref: "创建", action: "press" }] })
    const after = driver.state.revision
    expect(after).toBeGreaterThan(before)

    const settled = driver.state.revision
    driver.task.status()
    expect(driver.state.revision).toBe(settled)
  })

  it("订阅者抛错不会打断 act", async () => {
    const { driver } = setup()
    driver.subscribe(() => {
      throw new Error("bad listener")
    })
    await expect(
      driver.agent.act({ steps: [{ ref: "创建", action: "press" }] }),
    ).resolves.toMatchObject({ ok: true })
  })
})

describe("没包任务的提示", () => {
  it("连续两次 act 且没有任务时，第二次带回 hint", async () => {
    const { driver } = setup()
    const first = await driver.agent.act({
      steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }],
    })
    expect(first.hint).toBeUndefined()

    const second = await driver.agent.act({
      steps: [{ ref: "角色筛选", action: "setValue", args: ["只读"] }],
    })
    expect(second.hint).toContain("page_task")
  })

  it("包在任务里就不出现 hint", async () => {
    const { driver } = setup()
    driver.task.begin("加用户")

    await driver.agent.act({ steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] })
    const outcome = await driver.agent.act({
      steps: [{ ref: "角色筛选", action: "setValue", args: ["只读"] }],
    })

    expect(outcome.hint).toBeUndefined()
    expect(outcome.taskId).toBeTruthy()
    driver.task.end()
  })
})
