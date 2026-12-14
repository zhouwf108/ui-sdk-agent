import { describe, expect, it } from "vitest"
import { toWireMessage, type A2uiMessage, type A2uiOutboundMessage } from "@ui-sdk-a2ui/core"
import { fire, mountSurface, process } from "./test-utils"

/** 在 `mountSurface` 之上多收一份出站信封，断言 wire 形态。 */
function mountWithOutbound(components: unknown[], dataModel: Record<string, unknown> = {}) {
  const outbound: A2uiOutboundMessage[] = []
  const mounted = mountSurface(components, dataModel, {
    onOutbound: (message) => {
      outbound.push(message)
    },
  })
  return { ...mounted, outbound }
}

describe("交互组件", () => {
  it("Button 派发 action，同时给出 1.0 wire 信封", () => {
    const mounted = mountWithOutbound(
      [
        {
          id: "root",
          component: "Button",
          child: "label",
          action: { event: { name: "submit", context: { who: { "@path": "/who" } } } },
        },
        { id: "label", component: "Text", text: "提交" },
      ],
      { who: "Ada" },
    )

    const button = mounted.host.querySelector('[data-a2ui-component="Button"]') as HTMLElement
    expect(button.tagName).toBe("BUTTON")
    fire(button)

    expect(mounted.actions).toHaveLength(1)
    expect(mounted.actions[0]).toMatchObject({
      name: "submit",
      surfaceId: "main",
      sourceComponentId: "root",
      context: { who: "Ada" },
    })

    // 同一个 action 也走传输通道，宿主直接转发即可
    expect(mounted.outbound).toHaveLength(1)
    const wire = toWireMessage(mounted.outbound[0]) as {
      version: string
      action: Record<string, unknown>
    }
    expect(wire.version).toBe("1.0")
    expect(wire.action).toMatchObject({ name: "submit", surfaceId: "main", sourceComponentId: "root" })
    mounted.unmount()
  })

  it("Tabs 默认第一页，点标签换页", () => {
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

    const tabs = [...mounted.host.querySelectorAll('[role="tab"]')] as HTMLElement[]
    expect(tabs.map((tab) => tab.textContent)).toEqual(["概览", "详情"])
    expect(tabs[0].getAttribute("aria-selected")).toBe("true")
    expect(mounted.host.textContent).toContain("概览内容")

    fire(tabs[1])
    expect(tabs[1].getAttribute("aria-selected")).toBe("true")
    expect(mounted.host.textContent).toContain("详情内容")
    mounted.unmount()
  })

  it("Modal 点 trigger 打开弹窗，@accessibility.label 成为可访问名", () => {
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

    const wrapper = mounted.host.querySelector('[data-a2ui-component="Modal"]') as HTMLElement
    expect(wrapper.getAttribute("data-a2ui-part")).toBe("trigger")
    expect(document.body.textContent).not.toContain("弹窗正文")

    fire(wrapper)
    expect(document.body.textContent).toContain("弹窗正文")

    // jsdom 没有 Popover API，弹窗内部按 UA 样式是 display:none；与 Vue / React 版一致，
    // 改用 DOM 钩子断言可访问名与关闭按钮，而不是 getByRole。
    const content = document.querySelector('[role="dialog"]') as HTMLElement | null
    expect(content).toBeTruthy()
    expect(content?.getAttribute("aria-label")).toBe("确认对话框")
    const close = document.querySelector('[data-a2ui-part="close"]') as HTMLElement | null
    expect(close?.getAttribute("aria-label")).toBe("Close")

    fire(close as HTMLElement)
    expect(document.body.textContent).not.toContain("弹窗正文")
    mounted.unmount()
  })

  it("List 只让主轴滚动，Card 渲染唯一子节点", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["list"] },
      { id: "list", component: "List", direction: "horizontal", children: ["card"] },
      { id: "card", component: "Card", child: "inside" },
      { id: "inside", component: "Text", text: "卡片内容" },
    ])

    const list = mounted.host.querySelector('[data-a2ui-component="List"]') as HTMLElement
    expect(list.style.overflowX).toBe("auto")
    expect(list.style.overflowY).toBe("hidden")
    expect(mounted.host.textContent).toContain("卡片内容")
    mounted.unmount()
  })

  it("process 投递 updateDataModel 后节点重渲染，不重建 surface", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: { "@path": "/title" } }], { title: "一" })
    expect(mounted.host.textContent).toContain("一")

    const surface = mounted.host.querySelector("[data-a2ui-surface]") as HTMLElement
    process(mounted.a2ui, [
      { version: "1.0", updateDataModel: { surfaceId: "main", path: "/title", value: "二" } },
    ] as A2uiMessage[])

    expect(mounted.host.textContent).toContain("二")
    // 同一块 surface 元素被复用，不是整棵重建
    expect(mounted.host.querySelector("[data-a2ui-surface]")).toBe(surface)
    mounted.unmount()
  })
})
