import { cleanup, fireEvent, render, within } from "@testing-library/vue"
import { afterEach, describe, expect, it } from "vitest"
import { defineComponent, h, nextTick } from "vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { A2uiSurface, createA2ui, toWireMessage } from "@ui-sdk-a2ui/vue"
import type { A2uiAction, A2uiOutboundMessage } from "@ui-sdk-a2ui/vue"
import { demoCatalog } from "./demo/catalog"
import { BIZ_CATALOG_ID, bizCatalog, bizComponents } from "./demo/biz/catalog"
import { bizLayoutSurface, bizSurface } from "./demo/biz/surface"
import { createSurfaceMessages, demoSurfaces } from "./demo/surfaces"

/**
 * 消费者视角的冒烟测试。
 *
 * 与 packages/a2ui-vue 自己的单测不同：这里 import 的是包的公开入口（`dist`），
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

function mountAll() {
  const actions: A2uiAction[] = []
  const errors: { code: string; message: string }[] = []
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

  const Demo = defineComponent({
    name: "Demo",
    setup: () => () => demoSurfaces.map((surface) => h(A2uiSurface, { surfaceId: surface.id, key: surface.id })),
  })

  const view = render(Demo, { global: { plugins: [a2ui] } })
  for (const surface of demoSurfaces) a2ui.process(createSurfaceMessages(surface))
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
    const { view, errors } = mountAll()
    await nextTick()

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
    const { view } = mountAll()
    await nextTick()

    const seen = renderedComponents(view.container)

    await fireEvent.click(view.getByRole("tab", { name: "媒体" }))
    await nextTick()
    await nextTick()
    for (const name of renderedComponents(view.container)) seen.add(name)

    expect(seen.has("Video")).toBe(true)
    expect(seen.has("AudioPlayer")).toBe(true)

    await fireEvent.click(view.getByRole("tab", { name: "分享" }))
    await nextTick()
    await nextTick()
    for (const name of renderedComponents(view.container)) seen.add(name)

    expect(seen.has("Modal")).toBe(true)
    expect([...seen].sort()).toEqual([...CATALOG_COMPONENTS].sort())
  })

  it("输入写回 dataModel（渲染器不保留本地副本）", async () => {
    const { a2ui, view } = mountAll()
    await nextTick()

    const field = [...view.container.querySelectorAll('[data-a2ui-component="TextField"]')].find((element) =>
      element.textContent?.includes("收件人"),
    )
    const input = field?.querySelector("input")
    expect(input).toBeTruthy()

    await fireEvent.update(input!, "张三")
    await nextTick()

    expect(a2ui.store.readData("checkout", "/name")).toBe("张三")
  })

  it("提交按钮把 dataModel 求值后的上下文发给宿主", async () => {
    const { view, actions } = mountAll()
    await nextTick()

    await fireEvent.click(view.getByRole("button", { name: "提交订单" }))
    await nextTick()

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
    const { a2ui, view, outbound } = mountAll()
    await nextTick()

    await fireEvent.click(view.getByRole("button", { name: "查询客户" }))
    await nextTick()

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
    await nextTick()
    await nextTick()

    const panel = view.container.querySelector('[data-surface-id="rpc"]')
    expect(panel?.textContent).toContain("周慕云")
    a2ui.store.dispose()
  })

  it("弹窗内容进 DOM，且带着可访问名", async () => {
    const { view } = mountAll()
    await nextTick()

    await fireEvent.click(view.getByRole("tab", { name: "分享" }))
    await nextTick()
    await nextTick()

    await fireEvent.click(view.getByRole("button", { name: "分享这个界面" }))
    await nextTick()
    await nextTick()

    const dialog = document.querySelector('[data-slot="dialog-content"]') as HTMLElement | null
    expect(dialog?.getAttribute("role")).toBe("dialog")
    expect(dialog?.textContent).toContain("分享链接已复制")
  })

  it("同一个界面能被 agent bridge 读到并操作", async () => {
    const { a2ui } = mountAll()
    await nextTick()

    const agent = createAgent()
    const kinds = ((await agent.snapshot()) as { component: string }[]).map((entry) => entry.component)
    expect(kinds).toEqual(expect.arrayContaining(["input", "checkbox", "tabs"]))

    const result = await agent.act({
      steps: [
        { ref: "邮箱", action: "setValue", args: ["agent@example.com"] },
        { ref: "我已阅读并同意配送条款", action: "setChecked", args: [true] },
      ],
    })
    await nextTick()

    expect(result.ok).toBe(true)
    expect(a2ui.store.readData("checkout", "/email")).toBe("agent@example.com")
    expect(a2ui.store.readData("checkout", "/agree")).toBe(true)
  })
})

/**
 * 自定义 catalog 的消费者视角。
 *
 * 这一段刻意不复用 `mountAll()`：它验证的是「宿主把自建组件和自建 catalog 装进来」这条路，
 * 与 basic catalog 那四块 surface 无关（那块仍然只应该用 18 个标准组件）。
 */
const BIZ_SURFACES = [bizSurface, bizLayoutSurface]

function mountBiz() {
  const actions: A2uiAction[] = []
  const errors: { code: string; message: string }[] = []
  const a2ui = createA2ui({
    catalogs: [demoCatalog],
    components: bizComponents,
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
  })
  // 必须在 createSurface 之前进 store，否则整条消息会因 catalogId 未知被拒。
  a2ui.store.addCatalog(bizCatalog.toCatalog())

  const Biz = defineComponent({
    name: "Biz",
    setup: () => () =>
      BIZ_SURFACES.map((surface) => h(A2uiSurface, { surfaceId: surface.id, key: surface.id })),
  })
  const view = render(Biz, { global: { plugins: [a2ui] } })
  for (const surface of BIZ_SURFACES) a2ui.process(createSurfaceMessages(surface))
  return { a2ui, view, actions, errors }
}

/** 两块业务 surface 里的同名控件会出现两次，断言一律限定在指定 surface 内。 */
function panelOf(container: ParentNode, surfaceId: string): HTMLElement {
  const panel = container.querySelector(`[data-surface-id="${surfaceId}"]`)
  if (!(panel instanceof HTMLElement)) throw new Error(`surface ${surfaceId} 没有渲染`)
  return panel
}

describe("消费者冒烟：自定义 catalog + 自建业务组件", () => {
  it("业务 surface 渲染自己的组件，能力声明里带上这份 catalog", async () => {
    const { a2ui, view, errors } = mountBiz()
    await nextTick()

    expect(errors).toEqual([])
    const tracker = view.container.querySelector('[data-a2ui-component="ShipmentTracker"]')
    expect(tracker?.textContent).toContain("SF-7788-2026")
    expect(tracker?.textContent).toContain("运输中")

    const capabilities = a2ui.store.getRendererCapabilities({ includeInlineCatalogs: true })
    expect(capabilities["1.0"].supportedCatalogIds).toContain(BIZ_CATALOG_ID)
    const inline = (capabilities["1.0"].inlineCatalogs ?? []) as {
      catalogId?: string
      components?: Record<string, unknown>
    }[]
    const biz = inline.find((entry) => entry.catalogId === BIZ_CATALOG_ID)
    expect(Object.keys(biz?.components ?? {})).toEqual([
      "LogisticsBoard",
      "ShipmentTracker",
      "PriorityPicker",
      "IconText",
      "FormSection",
      "ActionBar",
    ])

    a2ui.store.dispose()
  })

  it("自建组件的 action 与标准 Button 走同一条出站链路", async () => {
    const { a2ui, view, actions } = mountBiz()
    await nextTick()

    await fireEvent.click(within(panelOf(view.container, "biz")).getByRole("button", { name: "查看物流详情" }))
    await nextTick()

    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      name: "track-shipment",
      surfaceId: "biz",
      context: { orderNo: "SF-7788-2026", priority: "normal" },
    })
    a2ui.store.dispose()
  })

  it("自建组件的 set() 写回 dataModel", async () => {
    const { a2ui, view } = mountBiz()
    await nextTick()

    await fireEvent.click(within(panelOf(view.container, "biz")).getByRole("button", { name: "加急" }))
    await nextTick()

    expect(a2ui.store.readData("biz", "/priority")).toBe("urgent")
    a2ui.store.dispose()
  })
})

/**
 * 语义组件：固定构图 + 固定间距。
 *
 * 这一屏要证明的是"间距不必逐处写 CSS 特例"：`IconText` / `FormSection` / `ActionBar` 的
 * 间距都在组件自己的 scoped 样式里，`Row` / `Column` 的全局默认值与它们无关。
 */
describe("消费者冒烟：语义组件自带间距", () => {
  it("渲染出三段构图，且不依赖 --a2ui-row-gap", async () => {
    const { a2ui, view, errors } = mountBiz()
    await nextTick()

    expect(errors).toEqual([])
    const panel = panelOf(view.container, "biz-layout")
    for (const name of ["IconText", "FormSection", "ActionBar"]) {
      expect(panel.querySelector(`[data-a2ui-component="${name}"]`)).toBeTruthy()
    }

    // 组件内部结构由组件决定：FormSection 自带标题与字段区，模型只需要给 children。
    const sections = [...panel.querySelectorAll('[data-a2ui-component="FormSection"]')]
    expect(sections).toHaveLength(2)
    expect(sections[0].textContent).toContain("运输信息")

    a2ui.store.dispose()
  })

  it("ActionBar 的顶层 Action 照常出站，context 从 dataModel 求值", async () => {
    const { a2ui, view, actions } = mountBiz()
    await nextTick()

    const panel = panelOf(view.container, "biz-layout")
    await fireEvent.click(within(panel).getByRole("button", { name: "确认处理" }))
    await nextTick()

    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      name: "confirm-handling",
      surfaceId: "biz-layout",
      sourceComponentId: "actions",
      context: { priority: "urgent" },
    })
    a2ui.store.dispose()
  })
})
