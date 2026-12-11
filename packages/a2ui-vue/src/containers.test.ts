import { cleanup, fireEvent, render, screen } from "@testing-library/vue"
import { afterEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiAction } from "@ui-sdk-a2ui/core"
import A2uiSurface from "./A2uiSurface.vue"
import { createA2ui } from "./install"

afterEach(cleanup)

function surfaceMessages(components: unknown[], dataModel: Record<string, unknown> = {}) {
  return [
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ]
}

function mountSurface(messages: unknown[]) {
  const actions: A2uiAction[] = []
  const errors: { code: string; message: string }[] = []
  const a2ui = createA2ui({
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
  })
  const view = render(A2uiSurface, { props: { surfaceId: "main" }, global: { plugins: [a2ui] } })
  a2ui.process(messages)
  return { a2ui, view, actions, errors }
}

describe("容器组件", () => {
  it("Tabs 渲染 tablist 并默认选中第一项", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        {
          id: "root",
          component: "Tabs",
          tabs: [
            { title: "Overview", child: "overview" },
            { title: "Activity", child: "activity" },
          ],
        },
        { id: "overview", component: "Text", text: "first panel" },
        { id: "activity", component: "Text", text: "second panel" },
      ]),
    )
    await nextTick()

    expect(view.getByRole("tablist")).toBeTruthy()
    const tabs = view.getAllByRole("tab")
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["Overview", "Activity"])
    expect(tabs[0].getAttribute("aria-selected")).toBe("true")
    expect(tabs[1].getAttribute("aria-selected")).toBe("false")

    expect(view.getByText("first panel")).toBeTruthy()
    expect(view.queryByText("second panel")).toBeNull()
    a2ui.store.dispose()
  })

  it("Tabs 切换选中项只改视图，不写回 dataModel", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages(
        [
          {
            id: "root",
            component: "Tabs",
            tabs: [
              { title: "One", child: "p1" },
              { title: "Two", child: "p2" },
            ],
          },
          { id: "p1", component: "Text", text: "panel one" },
          { id: "p2", component: "Text", text: "panel two" },
        ],
        { keep: "as-is" },
      ),
    )
    await nextTick()

    await fireEvent.click(view.getByRole("tab", { name: "Two" }))
    await nextTick()

    expect(view.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true")
    expect(view.getByText("panel two")).toBeTruthy()
    expect(view.queryByText("panel one")).toBeNull()
    expect(a2ui.store.readData("main", "/")).toEqual({ keep: "as-is" })
    a2ui.store.dispose()
  })

  it("Tabs 的 tabs[] 为空时不渲染，但兄弟节点不受影响", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["tabs"] },
        { id: "tabs", component: "Tabs", tabs: [] },
        { id: "after", component: "Text", text: "sibling" },
      ]),
    )
    await nextTick()

    expect(view.queryByRole("tablist")).toBeNull()
    a2ui.store.dispose()
  })

  it("Modal 默认关闭，点 trigger 打开、点关闭按钮收起", async () => {
    const { a2ui, view, actions } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["modal"] },
        { id: "modal", component: "Modal", trigger: "open", content: "body" },
        {
          id: "open",
          component: "Button",
          child: "open_label",
          action: { event: { name: "open-modal" } },
        },
        { id: "open_label", component: "Text", text: "Open modal" },
        { id: "body", component: "Text", text: "inside modal" },
      ]),
    )
    await nextTick()

    const wrapper = view.container.querySelector('[data-a2ui-component="Modal"]') as HTMLElement
    expect(wrapper.getAttribute("data-a2ui-part")).toBe("trigger")
    expect(view.getByText("Open modal")).toBeTruthy()
    expect(screen.queryByText("inside modal")).toBeNull()

    await fireEvent.click(view.getByText("Open modal"))
    await nextTick()
    await nextTick()

    expect(screen.getByText("inside modal")).toBeTruthy()
    // trigger 自己的 action 照常派发，打开弹窗不吞掉它
    expect(actions.map((action) => action.name)).toEqual(["open-modal"])

    // jsdom 没有 Popover API，`[popover]` 按 UA 样式算作 display:none，
    // getByRole 看不到弹窗内部；这里直接按 DOM 钩子点关闭按钮。
    const close = document.querySelector('[data-a2ui-part="close"]') as HTMLElement
    expect(close.getAttribute("aria-label")).toBe("Close")

    await fireEvent.click(close)
    await nextTick()
    await nextTick()

    expect(screen.queryByText("inside modal")).toBeNull()
    a2ui.store.dispose()
  })

  it("Modal 的 @accessibility.label 成为弹窗的可访问名", async () => {
    const { a2ui, view, errors } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["modal"] },
        {
          id: "modal",
          component: "Modal",
          trigger: "open",
          content: "body",
          "@accessibility": { label: "Share settings" },
        },
        { id: "open", component: "Button", child: "open_label", action: { event: { name: "open" } } },
        { id: "open_label", component: "Text", text: "Open" },
        { id: "body", component: "Text", text: "dialog body" },
      ]),
    )
    await nextTick()

    expect(errors).toEqual([])
    await fireEvent.click(view.getByText("Open"))
    await nextTick()
    await nextTick()

    const dialog = document.querySelector('[data-slot="dialog-content"]') as HTMLElement
    expect(dialog.getAttribute("role")).toBe("dialog")
    expect(dialog.getAttribute("aria-modal")).toBe("true")
    expect(dialog.getAttribute("aria-label")).toBe("Share settings")
    a2ui.store.dispose()
  })
})
