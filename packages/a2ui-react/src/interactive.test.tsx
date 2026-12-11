import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiAction, A2uiMessage } from "@ui-sdk-a2ui/core"
import { A2uiSurface } from "./A2uiSurface"
import { createA2ui } from "./install"

afterEach(cleanup)

function mount(components: unknown[], dataModel: Record<string, unknown> = {}) {
  const actions: A2uiAction[] = []
  const a2ui = createA2ui({
    onAction: (action) => {
      actions.push(action)
    },
  })
  const view = render(
    <a2ui.Provider>
      <A2uiSurface surfaceId="main" />
    </a2ui.Provider>,
  )
  act(() => {
    a2ui.process([
      {
        version: "1.0",
        createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
      },
    ] as A2uiMessage[])
  })
  return { a2ui, view, actions }
}

function click(element: Element) {
  act(() => {
    fireEvent.click(element)
  })
}

describe("交互组件", () => {
  it("Button 派发 action，名字与 sourceComponentId 都来自节点", () => {
    const { a2ui, view, actions } = mount([
      { id: "root", component: "Button", child: "label", action: { event: { name: "submit" } } },
      { id: "label", component: "Text", text: "提交" },
    ])

    click(view.getByRole("button"))
    expect(actions).toHaveLength(1)
    expect(actions[0].name).toBe("submit")
    expect(actions[0].sourceComponentId).toBe("root")
    expect(actions[0].surfaceId).toBe("main")
    a2ui.store.dispose()
  })

  it("Tabs 默认第一页，点标签换页", () => {
    const { a2ui, view } = mount([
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

    click(view.getByRole("tab", { name: "详情" }))
    expect(view.getByText("详情内容")).toBeTruthy()
    a2ui.store.dispose()
  })

  it("Modal 点 trigger 打开弹窗，@accessibility.label 成为可访问名", () => {
    const { a2ui, view } = mount(
      [
        {
          id: "root",
          component: "Modal",
          trigger: "open",
          content: "body",
          "@accessibility": { label: "确认对话框" },
        },
        { id: "open", component: "Text", text: "打开" },
        { id: "body", component: "Text", text: "弹窗正文" },
      ],
      {},
    )

    const wrapper = view.container.querySelector('[data-a2ui-component="Modal"]') as HTMLElement
    expect(wrapper.getAttribute("data-a2ui-part")).toBe("trigger")
    expect(screen.queryByText("弹窗正文")).toBeNull()

    click(wrapper)
    expect(screen.getByText("弹窗正文")).toBeTruthy()

    // jsdom 没有 Popover API，弹窗内部按 UA 样式是 display:none，getByRole 看不见；
    // 与 Vue 版一致，改用 DOM 钩子断言可访问名与关闭按钮。
    const content = document.querySelector('[data-slot="dialog-content"]') as HTMLElement
    expect(content.getAttribute("aria-label")).toBe("确认对话框")
    const close = document.querySelector('[data-a2ui-part="close"]') as HTMLElement
    expect(close.getAttribute("aria-label")).toBe("Close")

    click(close)
    expect(screen.queryByText("弹窗正文")).toBeNull()
    a2ui.store.dispose()
  })

  it("List 只让主轴滚动，Card 渲染唯一子节点", () => {
    const { a2ui, view } = mount([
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
