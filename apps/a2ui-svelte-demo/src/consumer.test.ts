import { cleanup, fireEvent, render, screen } from "@testing-library/svelte"
import { tick } from "svelte"
import { afterEach, describe, expect, it } from "vitest"
import { createAgent } from "@ui-sdk/svelte/agent"
import { createA2ui, toWireMessage } from "@ui-sdk-a2ui/svelte"
import type { A2uiAction, A2uiIssue, A2uiOutboundMessage } from "@ui-sdk-a2ui/svelte"
import { demoCatalog } from "./demo/catalog"
import { createSurfaceMessages, demoSurfaces } from "./demo/surfaces"
import ConsumerHarness from "./ConsumerHarness.svelte"

/**
 * 消费者视角的冒烟测试。
 *
 * 与 packages/a2ui-svelte 自己的单测不同：这里 import 的是包的公开入口（`dist`），
 * 并且跑在 demo 自己的 Vite 配置下，验证「别的宿主装这个包、用别人的构建配置」能不能一起工作。
 */

const CATALOG_COMPONENTS = [
  "Text",
  "Image",
  "Icon",
  "Video",
  "AudioPlayer",
  "Row",
  "Column",
  "List",
  "Card",
  "Tabs",
  "Modal",
  "Divider",
  "Button",
  "TextField",
  "CheckBox",
  "ChoicePicker",
  "Slider",
  "DateTimeInput",
]

afterEach(cleanup)

async function mountAll() {
  const actions: A2uiAction[] = []
  const errors: A2uiIssue[] = []
  const outbound: A2uiOutboundMessage[] = []

  const a2ui = createA2ui({
    catalogs: [demoCatalog],
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
    onOutbound: (message) => {
      outbound.push(message)
    },
  })

  const view = render(ConsumerHarness, { props: { store: a2ui.store, registry: a2ui.registry } })

  // 先让 `$effect` 挂上订阅，再投消息；否则首批 surface 变更没人接。
  await tick()
  for (const surface of demoSurfaces) a2ui.process(createSurfaceMessages(surface))
  await tick()

  return { a2ui, view, actions, errors, outbound }
}

function renderedComponents(container: ParentNode): Set<string> {
  return new Set(
    [...container.querySelectorAll("[data-a2ui-component]")].map(
      (element) => element.getAttribute("data-a2ui-component") ?? "",
    ),
  )
}

describe("消费者冒烟：包的公开入口 + 本项目的 Vite 配置", () => {
  it("四块 surface 全部渲染，没有 schema 错误，18 个组件里 15 个首屏可见", async () => {
    const { view, errors } = await mountAll()

    expect(errors).toEqual([])
    expect(view.container.querySelectorAll("[data-a2ui-surface]")).toHaveLength(4)

    const rendered = renderedComponents(view.container)
    // Video / AudioPlayer 在「媒体」标签页、Modal 在「分享」标签页，首屏都不挂载。
    const expected = CATALOG_COMPONENTS.filter(
      (name) => name !== "Video" && name !== "AudioPlayer" && name !== "Modal",
    )
    expect([...rendered].sort()).toEqual([...expected].sort())
  })

  it("切过两个标签页后，18 个 catalog 组件全部出现过", async () => {
    const { view } = await mountAll()

    const seen = renderedComponents(view.container)

    await fireEvent.click(screen.getByRole("tab", { name: "媒体" }))
    await tick()
    for (const name of renderedComponents(view.container)) seen.add(name)

    expect(seen.has("Video")).toBe(true)
    expect(seen.has("AudioPlayer")).toBe(true)

    await fireEvent.click(screen.getByRole("tab", { name: "分享" }))
    await tick()
    for (const name of renderedComponents(view.container)) seen.add(name)

    expect(seen.has("Modal")).toBe(true)
    expect([...seen].sort()).toEqual([...CATALOG_COMPONENTS].sort())
  })

  it("输入写回 dataModel（渲染器不保留本地副本）", async () => {
    const { a2ui, view } = await mountAll()

    const field = [...view.container.querySelectorAll('[data-a2ui-component="TextField"]')].find((element) =>
      element.textContent?.includes("收件人"),
    )
    const input = field?.querySelector("input")
    expect(input).toBeTruthy()

    await fireEvent.input(input!, { target: { value: "张三" } })
    await tick()

    expect(a2ui.store.readData("checkout", "/name")).toBe("张三")
  })

  it("提交按钮把 dataModel 求值后的上下文发给宿主", async () => {
    const { actions } = await mountAll()

    await fireEvent.click(screen.getByRole("button", { name: "提交订单" }))
    await tick()

    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      name: "submit-order",
      surfaceId: "checkout",
      sourceComponentId: "submit",
      context: {
        name: "林小满",
        email: "linxm@example.com",
        delivery: ["standard"],
      },
    })
  })

  it("functionCall 走 agent：出站 callAgentFunction，回执后结果由 updateDataModel 落地", async () => {
    const { a2ui, view, outbound } = await mountAll()

    const lookup = screen.getByRole("button", { name: "查询客户" })
    await fireEvent.click(lookup)
    // callAgentFunction 在微任务里补发：等挂起调用建好再断言出站消息
    await Promise.resolve()
    await tick()

    expect(outbound).toHaveLength(1)
    const message = outbound[0]
    expect(message).toMatchObject({
      type: "callAgentFunction",
      surfaceId: "rpc",
      call: { name: "lookupCustomer", args: { id: "C-1001" } },
    })
    if (message.type !== "callAgentFunction") throw new Error("unreachable")

    // 发出去的就是 A2UI 1.0 的 wire 信封，宿主不用自己拼协议字段。
    const wire = toWireMessage(message) as {
      version: string
      callAgentFunction: { callFunction: Record<string, unknown> }
    }
    expect(wire.version).toBe("1.0")
    expect(wire.callAgentFunction.callFunction).toMatchObject({ "@call": "lookupCustomer", args: { id: "C-1001" } })

    // 假 agent：先结掉挂起的调用，再用 updateDataModel 写回结果。
    a2ui.process({
      version: "1.0",
      agentFunctionResponse: { functionCallId: message.functionCallId, value: { name: "周慕云" } },
    })
    a2ui.process([
      { version: "1.0", updateDataModel: { surfaceId: "rpc", path: "/customerName", value: "周慕云" } },
    ])
    await tick()

    const panel = view.container.querySelector('[data-surface-id="rpc"]')
    expect(panel?.textContent).toContain("周慕云")
    a2ui.store.dispose()
  })

  it("弹窗内容进 DOM，且带着可访问名", async () => {
    await mountAll()

    await fireEvent.click(screen.getByRole("tab", { name: "分享" }))
    await tick()
    await fireEvent.click(screen.getByRole("button", { name: "分享这个界面" }))
    await tick()

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).toBeTruthy()
    expect(dialog?.textContent).toContain("分享链接已复制")
  })

  it("同一个界面能被 agent bridge 读到并操作", async () => {
    const { a2ui } = await mountAll()

    const agent = createAgent()
    const kinds = ((await agent.snapshot()) as { component: string }[]).map((entry) => entry.component)
    expect(kinds).toEqual(expect.arrayContaining(["input", "checkbox", "tabs"]))

    const result = await agent.act({
      steps: [
        { ref: "邮箱", action: "setValue", args: ["agent@example.com"] },
        { ref: "我已阅读并同意配送条款", action: "setChecked", args: [true] },
      ],
    })
    await tick()

    expect(result.ok).toBe(true)

    expect(a2ui.store.readData("checkout", "/email")).toBe("agent@example.com")
    expect(a2ui.store.readData("checkout", "/agree")).toBe(true)
  })
})
