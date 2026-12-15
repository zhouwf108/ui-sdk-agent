import { afterEach, describe, expect, it } from "vitest"
import { createA2ui, toWireMessage, UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/web"
import type { A2uiAction, A2uiIssue, A2uiOutboundMessage } from "@ui-sdk-a2ui/web"
import { demoCatalog } from "./demo/catalog"
import { createSurfaceMessages, demoSurfaces } from "./demo/surfaces"

/**
 * 消费者视角的冒烟测试。
 *
 * 与 packages/a2ui-web 自己的单测不同：这里 import 的是包的公开入口（`dist`），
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

const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  document.body.replaceChildren()
})

function click(element: Element): void {
  ;(element as HTMLElement).click()
}

async function flush(times = 3): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
}

function typeInto(element: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event("input", { bubbles: true }))
}

function mountAll() {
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

  const container = document.createElement("div")
  document.body.append(container)

  const unmounts = demoSurfaces.map((surface) => a2ui.mount(surface.id, container))
  for (const surface of demoSurfaces) a2ui.process(createSurfaceMessages(surface))

  cleanups.push(() => {
    for (const unmount of unmounts) unmount()
    a2ui.store.dispose()
    container.remove()
  })

  return { a2ui, container, actions, errors, outbound }
}

function renderedComponents(container: ParentNode): Set<string> {
  return new Set(
    [...container.querySelectorAll("[data-a2ui-component]")].map(
      (element) => element.getAttribute("data-a2ui-component") ?? "",
    ),
  )
}

function surface(container: HTMLElement, surfaceId: string): HTMLElement {
  const element = container.querySelector(`[data-surface-id="${surfaceId}"]`)
  if (!element) throw new Error(`surface ${surfaceId} 没有渲染`)
  return element as HTMLElement
}

function buttonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(text))
  if (!button) throw new Error(`找不到按钮：${text}`)
  return button
}

describe("消费者冒烟：包的公开入口 + 本项目的 Vite 配置", () => {
  it("四块 surface 全部渲染，没有 schema 错误，18 个组件里 15 个首屏可见", async () => {
    const { container, errors } = mountAll()
    await flush()

    expect(errors).toEqual([])
    expect(container.querySelectorAll("[data-a2ui-surface]")).toHaveLength(4)

    const rendered = renderedComponents(container)
    // Video / AudioPlayer 在「媒体」标签页、Modal 在「分享」标签页，首屏都不挂载。
    const expected = CATALOG_COMPONENTS.filter(
      (name) => name !== "Video" && name !== "AudioPlayer" && name !== "Modal",
    )
    expect([...rendered].sort()).toEqual([...expected].sort())
  })

  it("切过两个标签页后，18 个 catalog 组件全部出现过", async () => {
    const { container } = mountAll()
    await flush()

    const seen = renderedComponents(container)
    const gallery = surface(container, "gallery")

    click(buttonByText(gallery, "媒体"))
    await flush()
    for (const name of renderedComponents(container)) seen.add(name)

    expect(seen.has("Video")).toBe(true)
    expect(seen.has("AudioPlayer")).toBe(true)

    click(buttonByText(gallery, "分享"))
    await flush()
    for (const name of renderedComponents(container)) seen.add(name)

    expect(seen.has("Modal")).toBe(true)
    expect([...seen].sort()).toEqual([...CATALOG_COMPONENTS].sort())
  })

  it("输入写回 dataModel（渲染器不保留本地副本）", async () => {
    const { a2ui, container } = mountAll()
    await flush()

    const field = [...surface(container, "checkout").querySelectorAll('[data-a2ui-component="TextField"]')].find(
      (element) => element.textContent?.includes("收件人"),
    )
    const input = field?.querySelector("input")
    expect(input).toBeTruthy()

    typeInto(input as HTMLInputElement, "张三")
    expect(a2ui.store.readData("checkout", "/name")).toBe("张三")
  })

  it("提交按钮把 dataModel 求值后的上下文发给宿主", async () => {
    const { container, actions } = mountAll()
    await flush()

    click(buttonByText(surface(container, "checkout"), "提交订单"))
    await flush()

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
    const { a2ui, container, outbound } = mountAll()
    await flush()

    click(buttonByText(surface(container, "rpc"), "查询客户"))
    await flush()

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
    expect(wire.callAgentFunction.callFunction).toMatchObject({
      "@call": "lookupCustomer",
      args: { id: "C-1001" },
    })

    // 假 agent：先结掉挂起的调用，再用 updateDataModel 写回结果。
    a2ui.process({
      version: "1.0",
      agentFunctionResponse: { functionCallId: message.functionCallId, value: { name: "周慕云" } },
    })
    a2ui.process([
      { version: "1.0", updateDataModel: { surfaceId: "rpc", path: "/customerName", value: "周慕云" } },
    ])
    await flush()

    expect(surface(container, "rpc").textContent).toContain("周慕云")
  })

  it("renderer 侧函数：callRendererFunction 的回执走 rendererFunctionResponse", async () => {
    const { a2ui, outbound } = mountAll()
    await flush()

    await a2ui.processAsync({
      version: "1.0",
      callRendererFunction: {
        surfaceId: "metrics",
        functionCallId: "local-1",
        callFunction: {
          "@call": "formatAmount",
          catalogId: UI_SDK_CATALOG_ID,
          args: { value: 12800, decimals: 0 },
        },
      },
    })
    await flush()

    const response = outbound.find((message) => message.type === "rendererFunctionResponse")
    expect(response).toMatchObject({ type: "rendererFunctionResponse", functionCallId: "local-1", value: "12,800" })
    const wire = toWireMessage(response!) as { version: string; rendererFunctionResponse: unknown }
    expect(wire.version).toBe("1.0")
  })

  it("弹窗内容进 DOM，且带着可访问名", async () => {
    const { container } = mountAll()
    await flush()

    const gallery = surface(container, "gallery")
    click(buttonByText(gallery, "分享"))
    await flush()
    click(buttonByText(gallery, "分享这个界面"))
    await flush()

    const dialog = document.querySelector('[data-slot="dialog-content"]') as HTMLElement | null
    expect(dialog?.getAttribute("role")).toBe("dialog")
    expect(dialog?.textContent).toContain("分享链接已复制")
  })
})
