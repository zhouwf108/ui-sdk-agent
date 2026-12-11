import { cleanup, fireEvent, render } from "@testing-library/vue"
import { afterEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import A2uiSurface from "./A2uiSurface.vue"
import { createA2ui } from "./install"

afterEach(cleanup)

interface AgentEntry {
  ref: string
  component: string
  label?: string
  text?: string[]
  buttons?: string[]
  items?: { value: string; label: string }[]
}

/**
 * A2UI 渲染出的界面同时是「agent 能操作的界面」：ui-sdk 的 agent bridge 按原语实例
 * 自注册，所以只有落在 ui-sdk 部件上的控件会进 `snapshot()`。
 * 这里锁住这条边界，避免以后改渲染实现时悄悄把可操作性弄丢。
 */
function mount(messages: unknown[]) {
  const agent = createAgent()
  const a2ui = createA2ui()
  const view = render(A2uiSurface, { props: { surfaceId: "main" }, global: { plugins: [a2ui] } })
  a2ui.process(messages)
  return { agent, a2ui, view }
}

function surfaceMessages(components: unknown[], dataModel: Record<string, unknown> = {}) {
  return [
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ]
}

describe("agent bridge", () => {
  it("交互控件进入 snapshot，纯展示内容不进", async () => {
    const { agent, a2ui } = mount(
      surfaceMessages(
        [
          { id: "root", component: "Column", children: ["copy", "btn", "field", "cb"] },
          { id: "copy", component: "Text", text: "Hello from A2UI" },
          { id: "btn", component: "Button", child: "btn_label", action: { event: { name: "go" } } },
          { id: "btn_label", component: "Text", text: "Press me" },
          { id: "field", component: "TextField", label: "Name", value: { "@path": "/name" } },
          { id: "cb", component: "CheckBox", label: "Agree", value: { "@path": "/checked" } },
        ],
        { name: "Ada", checked: false },
      ),
    )
    await nextTick()

    const snapshot = (await agent.snapshot()) as AgentEntry[]
    const kinds = snapshot.map((entry) => entry.component)
    expect(kinds).toEqual(expect.arrayContaining(["button", "input", "checkbox"]))

    const labels = snapshot.flatMap((entry) => (entry.label ? [entry.label] : []))
    expect(labels).toEqual(expect.arrayContaining(["Press me", "Name", "Agree"]))
    // 纯展示的 Text 没有对应的 ui-sdk 部件，因此 bridge 里没有它 —— 已知边界，不是缺陷
    expect(labels).not.toContain("Hello from A2UI")

    a2ui.store.dispose()
  })

  it("agent 改输入框的值会写回 A2UI dataModel", async () => {
    const { agent, a2ui } = mount(
      surfaceMessages([
        { id: "root", component: "Column", children: ["field"] },
        { id: "field", component: "TextField", label: "Name", value: { "@path": "/name" } },
      ]),
    )
    await nextTick()

    await agent.act({ steps: [{ ref: "Name", action: "setValue", args: ["Grace"] }] })
    await nextTick()

    expect(a2ui.store.readData("main", "/name")).toBe("Grace")
    a2ui.store.dispose()
  })

  it("Tabs 带上可选项，切换仍只影响视图", async () => {
    const { agent, a2ui } = mount(
      surfaceMessages([
        {
          id: "root",
          component: "Tabs",
          tabs: [
            { title: "One", child: "tab_one" },
            { title: "Two", child: "tab_two" },
          ],
        },
        { id: "tab_one", component: "Text", text: "first" },
        { id: "tab_two", component: "Text", text: "second" },
      ]),
    )
    await nextTick()

    const tabs = (await agent.snapshot()).find((entry) => (entry as AgentEntry).component === "tabs") as
      | AgentEntry
      | undefined
    expect(tabs?.items).toEqual([
      { value: "tab_one", label: "One" },
      { value: "tab_two", label: "Two" },
    ])
    a2ui.store.dispose()
  })

  it("弹窗打开后，Dialog 与内容文字进入 snapshot", async () => {
    const { agent, a2ui, view } = mount(
      surfaceMessages([
        { id: "root", component: "Column", children: ["modal"] },
        { id: "modal", component: "Modal", trigger: "open", content: "body" },
        { id: "open", component: "Button", child: "label", action: { event: { name: "open" } } },
        { id: "label", component: "Text", text: "Open modal" },
        { id: "body", component: "Text", text: "dialog body" },
      ]),
    )
    await nextTick()

    expect((await agent.snapshot()).some((entry) => entry.component === "dialog")).toBe(false)

    await fireEvent.click(view.getByText("Open modal"))
    await nextTick()
    await nextTick()

    const dialog = (await agent.snapshot()).find((entry) => (entry as AgentEntry).component === "dialog") as
      | AgentEntry
      | undefined
    expect(dialog?.text).toContain("dialog body")
    expect(dialog?.buttons).toContain("Close")
    a2ui.store.dispose()
  })
})
