import { Component, provideZonelessChangeDetection } from "@angular/core"
import { TestBed, type ComponentFixture } from "@angular/core/testing"
import { afterEach, describe, expect, it } from "vitest"
import { createAgent } from "@ui-sdk/angular/agent"
import { A2uiSurface, createA2ui, provideA2ui, toWireMessage } from "@ui-sdk-a2ui/angular"
import type { A2uiAction, A2uiOutboundMessage } from "@ui-sdk-a2ui/angular"
import { demoCatalog } from "./demo/catalog.js"
import { createSurfaceMessages, demoSurfaces } from "./demo/surfaces.js"

/**
 * 消费者视角的冒烟测试。
 *
 * 与 `packages/a2ui-angular` 自己的单测不同：这里 import 的是包的公开入口（`dist`），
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

@Component({
  selector: "demo-test-host",
  imports: [A2uiSurface],
  template: `
    @for (surface of surfaces; track surface.id) {
      <a2ui-surface [surfaceId]="surface.id" />
    }
  `,
})
class Host {
  protected readonly surfaces = demoSurfaces
}

afterEach(() => {
  TestBed.resetTestingModule()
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

  TestBed.configureTestingModule({
    imports: [Host],
    providers: [provideA2ui(a2ui), provideZonelessChangeDetection()],
  })

  const fixture = TestBed.createComponent(Host)
  for (const surface of demoSurfaces) a2ui.process(createSurfaceMessages(surface))

  const flush = () => {
    // 动态创建的组件是逐层下钻的，每一层都要一帧。
    for (let frame = 0; frame < 6; frame++) fixture.detectChanges()
  }
  flush()

  return { a2ui, fixture, actions, errors, outbound, flush }
}

function renderedComponents(container: ParentNode): Set<string> {
  return new Set(
    [...container.querySelectorAll("[data-a2ui-component]")].map(
      (element) => element.getAttribute("data-a2ui-component") ?? "",
    ),
  )
}

function buttonNamed(fixture: ComponentFixture<Host>, name: string): HTMLButtonElement {
  const button = [...fixture.nativeElement.querySelectorAll("button")].find((element: HTMLButtonElement) =>
    (element.getAttribute("aria-label") ?? element.textContent ?? "").includes(name),
  )
  if (!button) throw new Error(`找不到按钮：${name}`)
  return button
}

function tabNamed(fixture: ComponentFixture<Host>, name: string): HTMLElement {
  const tab = [...fixture.nativeElement.querySelectorAll('[role="tab"]')].find((element: HTMLElement) =>
    (element.textContent ?? "").includes(name),
  )
  if (!tab) throw new Error(`找不到标签页：${name}`)
  return tab
}

function click(element: Element): void {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
}

describe("消费者冒烟：包的公开入口 + 本项目的 Vite 配置", () => {
  it("四块 surface 全部渲染，没有 schema 错误，18 个组件里 15 个首屏可见", () => {
    const { fixture, errors } = mountAll()

    expect(errors).toEqual([])
    expect(fixture.nativeElement.querySelectorAll("[data-a2ui-surface]")).toHaveLength(4)

    const rendered = renderedComponents(fixture.nativeElement)
    // Video / AudioPlayer 在「媒体」标签页、Modal 在「分享」标签页，首屏都不挂载。
    const expected = CATALOG_COMPONENTS.filter(
      (name) => name !== "Video" && name !== "AudioPlayer" && name !== "Modal",
    )
    expect([...rendered].sort()).toEqual([...expected].sort())
  })

  it("切过两个标签页后，18 个 catalog 组件全部出现过", () => {
    const { fixture, flush } = mountAll()

    const seen = renderedComponents(fixture.nativeElement)

    click(tabNamed(fixture, "媒体"))
    flush()
    for (const name of renderedComponents(fixture.nativeElement)) seen.add(name)

    expect(seen.has("Video")).toBe(true)
    expect(seen.has("AudioPlayer")).toBe(true)

    click(tabNamed(fixture, "分享"))
    flush()
    for (const name of renderedComponents(fixture.nativeElement)) seen.add(name)

    expect(seen.has("Modal")).toBe(true)
    expect([...seen].sort()).toEqual([...CATALOG_COMPONENTS].sort())
  })

  it("输入写回 dataModel（渲染器不保留本地副本）", () => {
    const { a2ui, fixture, flush } = mountAll()

    const field = [...fixture.nativeElement.querySelectorAll('[data-a2ui-component="TextField"]')].find(
      (element: Element) => element.textContent?.includes("收件人"),
    )
    const input = field?.querySelector("input") as HTMLInputElement | null
    expect(input).toBeTruthy()

    input!.value = "张三"
    input!.dispatchEvent(new Event("input", { bubbles: true }))
    flush()

    expect(a2ui.store.readData("checkout", "/name")).toBe("张三")
  })

  it("提交按钮把 dataModel 求值后的上下文发给宿主", () => {
    const { actions, fixture } = mountAll()

    click(buttonNamed(fixture, "提交订单"))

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
    const { a2ui, fixture, outbound, flush } = mountAll()

    click(buttonNamed(fixture, "查询客户"))
    // callAgentFunction 在微任务里补发：等挂起调用建好再断言出站消息
    await new Promise((resolve) => setTimeout(resolve, 0))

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
    flush()

    const panel = fixture.nativeElement.querySelector('[data-surface-id="rpc"]') as HTMLElement
    expect(panel.textContent).toContain("周慕云")
    a2ui.store.dispose()
  })

  it("弹窗内容进 DOM，且带着可访问名", () => {
    const { fixture, flush } = mountAll()

    click(tabNamed(fixture, "分享"))
    flush()
    click(buttonNamed(fixture, "分享这个界面"))
    flush()

    const dialog = document.querySelector('[data-slot="dialog-content"]') as HTMLElement | null
    expect(dialog?.getAttribute("role")).toBe("dialog")
    expect(dialog?.textContent).toContain("分享链接已复制")
  })

  it("同一个界面能被 agent bridge 读到并操作", async () => {
    const { a2ui, flush } = mountAll()

    const agent = createAgent()
    const kinds = ((await agent.snapshot()) as { component: string }[]).map((entry) => entry.component)
    expect(kinds).toEqual(expect.arrayContaining(["input", "checkbox", "tabs"]))

    const result = await agent.act({
      steps: [
        { ref: "邮箱", action: "setValue", args: ["agent@example.com"] },
        { ref: "我已阅读并同意配送条款", action: "setChecked", args: [true] },
      ],
    })
    flush()

    expect(result.ok).toBe(true)
    expect(a2ui.store.readData("checkout", "/email")).toBe("agent@example.com")
    expect(a2ui.store.readData("checkout", "/agree")).toBe(true)
  })
})
