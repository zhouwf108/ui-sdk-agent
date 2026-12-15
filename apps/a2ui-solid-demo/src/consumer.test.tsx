import { render } from "@solidjs/web"
import { flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { A2uiSurface, createA2ui, toWireMessage } from "@ui-sdk-a2ui/solid"
import type { A2uiAction, A2uiOutboundMessage } from "@ui-sdk-a2ui/solid"
import { demoCatalog } from "./demo/catalog"
import { createSurfaceMessages, demoSurfaces } from "./demo/surfaces"

/**
 * 消费者视角的冒烟测试。
 *
 * 与 packages/a2ui-solid 自己的单测不同：这里 import 的是包的公开入口（`dist`），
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

let dispose: (() => void) | undefined
let store: ReturnType<typeof createA2ui>["store"] | undefined

afterEach(() => {
  dispose?.()
  store?.dispose()
  dispose = undefined
  store = undefined
  document.body.innerHTML = ""
})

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
  store = a2ui.store

  const host = document.createElement("div")
  document.body.appendChild(host)

  dispose = render(
    () => (
      <a2ui.Provider>
        {demoSurfaces.map((surface) => (
          <A2uiSurface surfaceId={surface.id} />
        ))}
      </a2ui.Provider>
    ),
    host,
  )

  for (const surface of demoSurfaces) a2ui.process(createSurfaceMessages(surface))
  flush()

  return { a2ui, host, actions, errors, outbound }
}

function renderedComponents(container: ParentNode): Set<string> {
  return new Set(
    [...container.querySelectorAll("[data-a2ui-component]")].map(
      (element) => element.getAttribute("data-a2ui-component") ?? "",
    ),
  )
}

function click(element: Element): void {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  flush()
}

function input(element: HTMLInputElement, value: string): void {
  element.value = value
  element.dispatchEvent(new Event("input", { bubbles: true }))
  flush()
}

function buttonWithText(host: HTMLElement, text: string): HTMLElement {
  const found = [...host.querySelectorAll('[data-a2ui-component="Button"]')].find((element) =>
    element.textContent?.includes(text),
  )
  if (!found) throw new Error(`button not found: ${text}`)
  return found as HTMLElement
}

function tabWithText(host: HTMLElement, text: string): HTMLElement {
  const found = [...host.querySelectorAll('[role="tab"]')].find((element) => element.textContent === text)
  if (!found) throw new Error(`tab not found: ${text}`)
  return found as HTMLElement
}

describe("消费者冒烟：包的公开入口 + 本项目的 Vite 配置", () => {
  it("四块 surface 全部渲染，没有 schema 错误，18 个组件里 15 个首屏可见", () => {
    const { host, errors } = mountAll()

    expect(errors).toEqual([])
    expect(host.querySelectorAll("[data-a2ui-surface]")).toHaveLength(4)

    const rendered = renderedComponents(host)
    // Video / AudioPlayer 在「媒体」标签页、Modal 在「分享」标签页，首屏都不挂载。
    const expected = CATALOG_COMPONENTS.filter(
      (name) => name !== "Video" && name !== "AudioPlayer" && name !== "Modal",
    )
    expect([...rendered].sort()).toEqual([...expected].sort())
  })

  it("切过两个标签页后，18 个 catalog 组件全部出现过", () => {
    const { host } = mountAll()

    const seen = renderedComponents(host)

    click(tabWithText(host, "媒体"))
    for (const name of renderedComponents(host)) seen.add(name)

    expect(seen.has("Video")).toBe(true)
    expect(seen.has("AudioPlayer")).toBe(true)

    click(tabWithText(host, "分享"))
    for (const name of renderedComponents(host)) seen.add(name)

    expect(seen.has("Modal")).toBe(true)
    expect([...seen].sort()).toEqual([...CATALOG_COMPONENTS].sort())
  })

  it("输入写回 dataModel（渲染器不保留本地副本）", () => {
    const { a2ui, host } = mountAll()

    const field = [...host.querySelectorAll('[data-a2ui-component="TextField"]')].find((element) =>
      element.textContent?.includes("收件人"),
    )
    const control = field?.querySelector("input")
    expect(control).toBeTruthy()

    input(control as HTMLInputElement, "张三")

    expect(a2ui.store.readData("checkout", "/name")).toBe("张三")
  })

  it("提交按钮把 dataModel 求值后的上下文发给宿主与传输层", () => {
    const { host, actions, outbound } = mountAll()

    click(buttonWithText(host, "提交订单"))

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

    expect(outbound).toHaveLength(1)
    const wire = toWireMessage(outbound[0]) as { version: string; action: Record<string, unknown> }
    expect(wire.version).toBe("1.0")
    expect(wire.action).toMatchObject({ name: "submit-order", surfaceId: "checkout" })
  })

  it("functionCall 走 agent：出站 callAgentFunction，回执后结果由 updateDataModel 落地", async () => {
    const { a2ui, host, outbound } = mountAll()

    click(buttonWithText(host, "查询客户"))
    // callAgentFunction 在微任务里补发：等挂起调用建好再断言出站消息
    await Promise.resolve()
    flush()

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
    flush()

    const panel = host.querySelector('[data-surface-id="rpc"]')
    expect(panel?.textContent).toContain("周慕云")
  })

  it("弹窗内容进 DOM，且带关闭按钮", () => {
    const { host } = mountAll()

    click(tabWithText(host, "分享"))
    click(buttonWithText(host, "分享这个界面"))
    flush()

    const dialog = document.querySelector('[role="dialog"]') as HTMLElement | null
    expect(dialog).toBeTruthy()
    expect(dialog?.textContent).toContain("分享链接已复制")
    expect(document.querySelector('[data-a2ui-part="close"]')).toBeTruthy()
  })
})
