import { cleanup, fireEvent, render } from "@testing-library/svelte"
import { tick } from "svelte"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import App from "./App.svelte"
import { seedDemo } from "./a2ui.svelte"

/**
 * demo 自身的冒烟：验证宿主侧代码（provider、工具按钮、日志面板）能真的跑起来。
 *
 * 渲染器行为由 `consumer.test.ts` 覆盖；这里只保证 App.svelte 接线没有断。
 */

beforeEach(() => {
  seedDemo()
})

afterEach(cleanup)

describe("demo 宿主", () => {
  it("四块 surface 与侧栏面板渲染出来", async () => {
    const { container } = render(App)
    await tick()

    expect(container.querySelectorAll("[data-a2ui-surface]")).toHaveLength(4)

    const titles = [...container.querySelectorAll(".panel-head h2")].map((node) => node.textContent ?? "")
    expect(titles.join(" ")).toContain("表单与校验")
    expect(titles.join(" ")).toContain("双向 RPC")

    // 侧栏：模拟 agent 工具、动作日志、出站消息、错误面板
    const aside = container.querySelector(".aside")
    expect(aside?.textContent).toContain("模拟 agent")
    expect(aside?.textContent).toContain("动作日志")
    expect(aside?.textContent).toContain("出站消息")
    expect(aside?.textContent).toContain("错误")
  })

  it("工具按钮能读 dataModel、追加指标", async () => {
    const { container, getByText } = render(App)
    await tick()

    await fireEvent.click(getByText("读取 dataModel"))
    await tick()

    const output = container.querySelector(".output")
    expect(output?.textContent).toContain("checkout")
    expect(output?.textContent).toContain("林小满")

    await fireEvent.click(getByText("追加一行指标"))
    await tick()

    const metrics = container.querySelector('[data-surface-id="metrics"]')
    expect(metrics?.textContent).toContain("agent 追加的指标")

    // action 日志面板订阅的是 store 的 action 流，不是 DOM 事件
    await fireEvent.click(getByText("提交订单"))
    await tick()

    expect(container.querySelector(".log-name")?.textContent).toBe("submit-order")
  })
})
