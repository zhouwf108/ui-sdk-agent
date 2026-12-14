import { cleanup, fireEvent, screen } from "@testing-library/svelte"
import { afterEach, describe, expect, it } from "vitest"
import { toWireMessage } from "@ui-sdk-a2ui/core"
import { flush, mountSurface } from "./helpers"

afterEach(cleanup)

async function click(element: Element): Promise<void> {
  await fireEvent.click(element)
}

describe("交互组件", () => {
  it("Button 派发 action，名字与 sourceComponentId 都来自节点", async () => {
    const { a2ui, view, actions } = await mountSurface([
      { id: "root", component: "Button", child: "label", action: { event: { name: "submit" } } },
      { id: "label", component: "Text", text: "提交" },
    ])

    await click(view.getByRole("button"))
    expect(actions).toHaveLength(1)
    expect(actions[0].name).toBe("submit")
    expect(actions[0].sourceComponentId).toBe("root")
    expect(actions[0].surfaceId).toBe("main")
    a2ui.store.dispose()
  })

  it("Button 的出站信封是 A2UI 1.0 的 wire 形态", async () => {
    const { a2ui, view, outbound } = await mountSurface([
      { id: "root", component: "Button", child: "label", action: { event: { name: "submit" } } },
      { id: "label", component: "Text", text: "提交" },
    ])

    await click(view.getByRole("button"))

    expect(outbound).toHaveLength(1)
    expect(outbound[0].type).toBe("action")
    const wire = toWireMessage(outbound[0]) as { version: string; action: { name: string } }
    expect(wire.version).toBe("1.0")
    expect(wire.action.name).toBe("submit")
    a2ui.store.dispose()
  })

  it("Tabs 默认第一页，点标签换页", async () => {
    const { a2ui, view } = await mountSurface([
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

    expect(view.getByRole("tab", { name: "概览" }).getAttribute("aria-selected")).toBe("true")
    expect(view.getByText("概览内容")).toBeTruthy()
    expect(view.queryByText("详情内容")).toBeNull()

    await click(view.getByRole("tab", { name: "详情" }))
    expect(view.getByText("详情内容")).toBeTruthy()
    a2ui.store.dispose()
  })

  it("Modal 点 trigger 打开弹窗，@accessibility.label 成为可访问名", async () => {
    const { a2ui, view } = await mountSurface([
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

    const wrapper = view.container.querySelector('[data-a2ui-component="Modal"]') as HTMLElement
    expect(wrapper.getAttribute("data-a2ui-part")).toBe("trigger")
    expect(screen.queryByText("弹窗正文")).toBeNull()

    await click(wrapper)
    await flush()
    expect(screen.getByText("弹窗正文")).toBeTruthy()

    // jsdom 没有 Popover API，弹窗内部按 UA 样式是 display:none，getByRole 看不见；
    // 与 React / Vue 版一致，改用 DOM 钩子断言可访问名与关闭按钮。
    const content = document.querySelector('[data-slot="dialog-content"]') as HTMLElement
    expect(content.getAttribute("aria-label")).toBe("确认对话框")
    const close = document.querySelector('[data-a2ui-part="close"]') as HTMLElement
    expect(close.getAttribute("aria-label")).toBe("Close")

    await click(close)
    await flush()
    expect(screen.queryByText("弹窗正文")).toBeNull()
    a2ui.store.dispose()
  })

  it("List 只让主轴滚动，Card 渲染唯一子节点", async () => {
    const { a2ui, view } = await mountSurface([
      { id: "root", component: "Column", children: ["list"] },
      { id: "list", component: "List", direction: "horizontal", children: ["card"] },
      { id: "card", component: "Card", child: "inside" },
      { id: "inside", component: "Text", text: "卡片内容" },
    ])

    const list = view.container.querySelector('[data-a2ui-component="List"]') as HTMLElement
    expect(list.style.overflowX).toBe("auto")
    expect(list.style.overflowY).toBe("hidden")
    expect(view.getByText("卡片内容")).toBeTruthy()
    a2ui.store.dispose()
  })
})
