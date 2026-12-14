import { afterEach, describe, expect, it } from "vitest"
import { A2uiRenderError, defineA2uiComponent, toWireMessage } from "@ui-sdk-a2ui/core"
import { createA2ui } from "./index"
import type { A2uiComponentContext } from "./index"
import { click, destroySurface, flush, mountSurface, surfaceMessages } from "./test-helpers"

afterEach(() => {
  document.body.replaceChildren()
})

describe("交互组件", () => {
  it("Button 派发 action：onOutbound 收到信封，toWireMessage 带 version 1.0", async () => {    const mounted = mountSurface([
      { id: "root", component: "Button", child: "label", action: { event: { name: "submit" } } },
      { id: "label", component: "Text", text: "提交" },
    ])
    await flush()

    click(mounted.target.querySelector('[data-a2ui-component="Button"] button')!)
    await flush()

    expect(mounted.actions).toHaveLength(1)
    expect(mounted.actions[0]).toMatchObject({
      name: "submit",
      surfaceId: "main",
      sourceComponentId: "root",
    })

    expect(mounted.outbound).toHaveLength(1)
    expect(mounted.outbound[0].type).toBe("action")
    const wire = toWireMessage(mounted.outbound[0]) as {
      version: string
      action: { name: string; surfaceId: string; sourceComponentId: string }
    }
    expect(wire.version).toBe("1.0")
    expect(wire.action).toMatchObject({ name: "submit", surfaceId: "main", sourceComponentId: "root" })

    destroySurface(mounted)
  })

  it("Button 的 variant 落在真正的 button 上，宿主只留 A2UI 钩子", async () => {
    const mounted = mountSurface([
      {
        id: "root",
        component: "Button",
        variant: "primary",
        child: "label",
        action: { event: { name: "submit" } },
      },
      { id: "label", component: "Text", text: "提交订单" },
    ])
    await flush()

    const root = mounted.target.querySelector('[data-a2ui-component="Button"]')!
    const button = root.querySelector("button")!

    // web.css 用 [data-slot="button"][data-variant="solid"] 选主按钮；
    // 写在 display:contents 的 <ui-button> 上不会被匹配到。
    expect(button.getAttribute("data-variant")).toBe("solid")
    expect(root.hasAttribute("data-variant")).toBe(false)
    expect(root.getAttribute("data-a2ui-variant")).toBe("primary")

    destroySurface(mounted)
  })

  it("Tabs 默认第一页，点标签换页且不写 dataModel", async () => {
    const mounted = mountSurface([
      {
        id: "root",
        component: "Tabs",
        tabs: [
          { title: "概览", child: "overview" },
          { title: "详情", child: "detail" },
        ],
      },
      { id: "overview", component: "Text", text: "概览内容" },
      { id: "detail", component: "Text", text: "详情内容" },
    ])
    await flush()

    const tabs = mounted.target.querySelector("ui-tabs") as HTMLElement & { value: string | null }
    expect(tabs).toBeTruthy()
    expect(tabs.value).toBeTruthy()

    const buttons = [...mounted.target.querySelectorAll("ui-tabs-tab button")] as HTMLButtonElement[]
    expect(buttons.map((button) => button.textContent)).toEqual(["概览", "详情"])
    expect(mounted.target.textContent).toContain("概览内容")
    expect(mounted.target.textContent).not.toContain("详情内容")

    click(buttons[1])
    await flush()
    expect(tabs.value).toBeTruthy()
    expect(mounted.target.textContent).toContain("详情内容")
    // 选中项是视图状态：协议里没有 selected 字段，不该写 dataModel。
    expect(mounted.a2ui.store.readData("main", "/")).toEqual({})

    destroySurface(mounted)
  })

  it("Modal 点 trigger 打开，@accessibility.label 成为 dialog 的可访问名", async () => {
    const mounted = mountSurface([
      {
        id: "root",
        component: "Modal",
        trigger: "open",
        content: "body",
        "@accessibility": { label: "确认对话框" },
      },
      { id: "open", component: "Text", text: "打开" },
      { id: "body", component: "Text", text: "弹窗正文" },
    ])
    await flush()

    const trigger = mounted.target.querySelector('[data-a2ui-part="trigger"]')!
    const dialog = trigger.closest("ui-dialog") as HTMLElement & { open: boolean }
    const slot = dialog.querySelector("ui-dialog-content") as HTMLElement
    expect(dialog).toBeTruthy()
    expect(dialog.open).toBe(false)
    // 关闭态内容留在 <ui-dialog> 里但被隐藏，不参与布局。
    expect(slot.hasAttribute("hidden")).toBe(true)

    click(trigger)
    await flush()
    expect(dialog.open).toBe(true)

    // 上游把内容 portal 到 document.body；角色与可访问名都在真正的 dialog 容器上。
    const content = document.querySelector('[data-slot="dialog-content"]') as HTMLElement | null
    expect(content).toBeTruthy()
    expect(content?.getAttribute("role")).toBe("dialog")
    expect(content?.getAttribute("aria-label")).toBe("确认对话框")
    expect(content?.textContent).toContain("弹窗正文")

    const close = document.querySelector('[data-a2ui-part="close"]') as HTMLElement
    expect(close.getAttribute("aria-label")).toBe("Close")
    click(close.querySelector("button")!)
    await flush()
    expect(dialog.open).toBe(false)
    expect(slot.hasAttribute("hidden")).toBe(true)

    destroySurface(mounted)
  })

  it("Modal 卸载时会先关闭：portal 到 body 的内容不残留", async () => {
    const mounted = mountSurface([
      { id: "root", component: "Modal", trigger: "open", content: "body" },
      { id: "open", component: "Text", text: "打开" },
      { id: "body", component: "Text", text: "弹窗正文" },
    ])
    await flush()

    click(mounted.target.querySelector('[data-a2ui-part="trigger"]')!)
    await flush()
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeTruthy()

    destroySurface(mounted)
    await flush()
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()
  })

  it("aria-* 落在真正的控件上，而不是 display:contents 包装或组件根节点", async () => {
    const mounted = mountSurface([
      {
        id: "root",
        component: "Button",
        child: "label",
        "@accessibility": { label: "提交订单" },
        action: { event: { name: "submit" } },
      },
      { id: "label", component: "Text", text: "提交" },
    ])
    await flush()

    const root = mounted.target.querySelector('[data-a2ui-component="Button"]')!
    expect(root.getAttribute("aria-label")).toBeNull()
    expect(root.querySelector("button")?.getAttribute("aria-label")).toBe("提交订单")

    destroySurface(mounted)
  })
})

describe("自定义元素与注册表", () => {
  it("defineSurfaceElement 注册后可放在纯 HTML 页面里", async () => {
    const renderer = createA2ui()
    renderer.process(surfaceMessages([{ id: "root", component: "Text", text: "from html" }], {}, "html"))

    const tag = "a2ui-surface-test-html"
    renderer.defineSurfaceElement(tag)

    const element = document.createElement(tag)
    element.setAttribute("surface-id", "html")
    document.body.append(element)
    await flush()

    expect(element.querySelector('[data-a2ui-component="Text"]')?.textContent).toBe("from html")
    expect(element.querySelector("[data-surface-id]")?.getAttribute("data-surface-id")).toBe("html")

    element.remove()
    renderer.store.dispose()
  })

  it("同一个 tag 注册两次给出清晰错误", () => {
    const renderer = createA2ui()
    const tag = "a2ui-surface-test-duplicate"
    renderer.defineSurfaceElement(tag)

    expect(() => renderer.defineSurfaceElement(tag)).toThrowError(A2uiRenderError)
    expect(() => renderer.defineSurfaceElement(tag)).toThrowError(/已经被注册/)
    renderer.store.dispose()
  })

  it("缺少 surface-id 的自定义元素直接报错，而不是渲染空壳", () => {
    const renderer = createA2ui()
    const tag = "a2ui-surface-test-missing"
    const Constructor = renderer.defineSurfaceElement(tag)

    const element = new Constructor()
    expect(() => element.connectedCallback()).toThrowError(/surface-id/)
    renderer.store.dispose()
  })

  it("自定义组件按同一个 (ctx) => Element 签名注册进注册表", () => {
    const badge = defineA2uiComponent({
      name: "Badge",
      description: "host supplied",
      component: (ctx: A2uiComponentContext) => {
        const element = document.createElement("span")
        ctx.watch((view: A2uiComponentContext) => {
          element.textContent = String(view.values.text ?? "")
        })
        return element
      },
    })

    const renderer = createA2ui({ components: [badge] })
    expect(renderer.registry.size).toBe(19)
    expect(renderer.registry.get("Badge")).toBe(badge)
    // 每次 createA2ui 都是独立注册表：自定义组件不会污染其他实例。
    const other = createA2ui()
    expect(other.registry.size).toBe(18)
    expect(other.registry.get("Badge")).toBeUndefined()

    renderer.store.dispose()
    other.store.dispose()
  })
})
