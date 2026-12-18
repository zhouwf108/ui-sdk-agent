import { cleanup, fireEvent, render } from "@testing-library/vue"
import { afterEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import { ComponentRegistry } from "@ui-sdk-a2ui/core"
import type { A2uiAction } from "@ui-sdk-a2ui/core"
import A2uiSurface from "./A2uiSurface.vue"
import { builtinComponents } from "./components/index"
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
  const view = render(A2uiSurface, {
    props: { surfaceId: "main" },
    global: { plugins: [a2ui] },
  })
  a2ui.process(messages)
  return { a2ui, view, actions, errors }
}

describe("A2uiSurface 渲染", () => {
  it("Text / Column / Button 各自落到正确的 DOM", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["title", "action"], justify: "center", align: "stretch" },
        { id: "title", component: "Text", text: "Hello A2UI", variant: "body" },
        {
          id: "action",
          component: "Button",
          child: "label",
          variant: "primary",
          action: { event: { name: "submit" } },
        },
        { id: "label", component: "Text", text: "Submit" },
      ]),
    )
    await nextTick()

    const column = view.container.querySelector('[data-a2ui-component="Column"]') as HTMLElement
    expect(column).toBeTruthy()
    expect(column.style.display).toBe("flex")
    expect(column.style.flexDirection).toBe("column")
    expect(column.style.justifyContent).toBe("center")
    expect(column.style.alignItems).toBe("stretch")

    expect(view.getByText("Hello A2UI")).toBeTruthy()

    const button = view.getByRole("button")
    expect(button.textContent?.trim()).toBe("Submit")
    expect(button.getAttribute("data-a2ui-component")).toBe("Button")
    expect(button.getAttribute("data-a2ui-variant")).toBe("primary")

    // 标签包在 data-a2ui-part="label" 里并继承前景色：深底按钮上的文字不该由宿主兜底。
    const label = button.querySelector('[data-a2ui-part="label"]') as HTMLElement
    expect(label).toBeTruthy()
    expect(label.textContent?.trim()).toBe("Submit")
    expect(label.style.color).toBe("inherit")
    expect(label.style.display).toBe("contents")
    a2ui.store.dispose()
  })

  it("点击 Button 派发 action，payload 与 A2UI 1.0 对齐", async () => {
    const { a2ui, view, actions } = mountSurface(
      surfaceMessages(
        [
          { id: "root", component: "Column", children: ["action"] },
          {
            id: "action",
            component: "Button",
            child: "label",
            action: { event: { name: "submit", context: { who: { "@path": "/name" } } } },
          },
          { id: "label", component: "Text", text: "Go" },
        ],
        { name: "Ada" },
      ),
    )
    await nextTick()

    await fireEvent.click(view.getByRole("button"))
    await nextTick()

    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      name: "submit",
      surfaceId: "main",
      sourceComponentId: "action",
      context: { who: "Ada" },
    })
    a2ui.store.dispose()
  })

  it("updateDataModel 驱动界面，deleteSurface 清空 DOM", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages(
        [
          { id: "root", component: "Column", children: ["title"] },
          { id: "title", component: "Text", text: { "@path": "/name" } },
        ],
        { name: "Ada" },
      ),
    )
    await nextTick()
    expect(view.getByText("Ada")).toBeTruthy()

    a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Grace" } }])
    await nextTick()
    expect(view.getByText("Grace")).toBeTruthy()
    expect(view.queryByText("Ada")).toBeNull()

    a2ui.process([{ version: "1.0", deleteSurface: { surfaceId: "main" } }])
    await nextTick()
    expect(view.queryByText("Grace")).toBeNull()
    expect(view.container.querySelector('[data-a2ui-component="Column"]')).toBeNull()
    a2ui.store.dispose()
  })

  it("@accessibility 落到 ARIA 属性", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["action"] },
        {
          id: "action",
          component: "Button",
          child: "label",
          "@accessibility": { label: "Submit the form", description: "Sends it to the agent" },
          action: { event: { name: "submit" } },
        },
        { id: "label", component: "Text", text: "OK" },
      ]),
    )
    await nextTick()

    const button = view.getByRole("button", { name: "Submit the form" })
    expect(button.getAttribute("aria-description")).toBe("Sends it to the agent")
    a2ui.store.dispose()
  })

  it("catalog 已声明但注册表里没有的组件渲染为占位，不打断兄弟", async () => {
    const registry = new ComponentRegistry(builtinComponents.filter((definition) => definition.name !== "Tabs"))
    const a2ui = createA2ui({ registry })
    const view = render(A2uiSurface, { props: { surfaceId: "main" }, global: { plugins: [a2ui] } })
    a2ui.process(
      surfaceMessages([
        { id: "root", component: "Column", children: ["tabs", "after"] },
        { id: "tabs", component: "Tabs", tabs: [{ title: "A", child: "after" }] },
        { id: "after", component: "Text", text: "after tabs" },
      ]),
    )
    await nextTick()

    expect(a2ui.registry.has("Tabs")).toBe(false)
    expect(view.getByText("after tabs")).toBeTruthy()
    expect(view.container.querySelector('[data-a2ui-component="Tabs"]')).toBeNull()
    a2ui.store.dispose()
  })
  it("List 的模板 child 按相对路径展开每一项", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages(
        [
          { id: "root", component: "List", children: { componentId: "item", path: "/items" }, direction: "vertical" },
          { id: "item", component: "Text", text: { "@path": "label" } },
        ],
        { items: [{ label: "One" }, { label: "Two" }] },
      ),
    )
    await nextTick()

    expect(view.getByText("One")).toBeTruthy()
    expect(view.getByText("Two")).toBeTruthy()
    const list = view.container.querySelector('[data-a2ui-component="List"]') as HTMLElement
    expect(list.style.overflowY).toBe("auto")
    a2ui.store.dispose()
  })

  it("Card 只渲染一个 child，Divider 落到 ui-sdk Separator", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["card", "divider"] },
        { id: "card", component: "Card", child: "inside" },
        { id: "inside", component: "Text", text: "card body" },
        { id: "divider", component: "Divider", axis: "horizontal" },
      ]),
    )
    await nextTick()

    expect(view.getByText("card body")).toBeTruthy()
    const separator = view.getByRole("separator")
    expect(separator.getAttribute("data-a2ui-component")).toBe("Divider")
    expect(separator.getAttribute("aria-orientation")).toBe("horizontal")
    a2ui.store.dispose()
  })

  it("Image 落到 alt，并拒绝不在白名单里的 URL", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["ok", "bad"] },
        { id: "ok", component: "Image", url: "https://example.com/a.png", description: "A photo" },
        { id: "bad", component: "Image", url: "javascript:alert(1)", description: "nope" },
      ]),
    )
    await nextTick()

    const image = view.getByAltText("A photo") as HTMLImageElement
    expect(image.getAttribute("src")).toBe("https://example.com/a.png")
    expect(view.container.querySelectorAll("img")).toHaveLength(1)
    expect(view.container.querySelector("[data-a2ui-invalid-media]")).toBeTruthy()
    a2ui.store.dispose()
  })

  it("协议表达不出来的几何由渲染层兜底：间距、卡片、错误槽", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages(
        [
          { id: "root", component: "Column", children: ["card"] },
          { id: "card", component: "Card", child: "fields" },
          { id: "fields", component: "Column", children: ["plain", "checked"] },
          { id: "plain", component: "TextField", label: "名称", value: { "@path": "/name" } },
          {
            id: "checked",
            component: "TextField",
            label: "编码",
            value: { "@path": "/code" },
            "@checks": [
              { condition: { "@call": "length", args: { value: { "@path": "/code" }, min: 3 } }, message: "太短" },
            ],
          },
        ],
        // 预填一个有内容但不满足 @checks 的值：开局就该看到提示，错误槽才有东西可放。
        { name: "", code: "ab" },
      ),
    )
    await nextTick()

    // Row / Column 没有 gap 属性，不给默认值字段就紧贴在一起。
    const columns = view.container.querySelectorAll('[data-a2ui-component="Column"]')
    for (const column of Array.from(columns) as HTMLElement[]) {
      expect(column.style.gap).toContain("--a2ui-gap")
    }

    // Card 只有 child + weight，内边距与描边是渲染层补的。
    const card = view.container.querySelector('[data-a2ui-component="Card"]') as HTMLElement
    const cardStyle = card.getAttribute("style") ?? ""
    expect(cardStyle).toContain("--a2ui-card-padding")
    expect(cardStyle).toContain("--a2ui-card-border-color")

    // 错误槽常驻：没报错的字段也留着槽（空文案），报错只往里填字，高度不变。
    const fields = card.querySelectorAll('[data-a2ui-component="TextField"]')
    const slots = Array.from(fields).map((field) => field.lastElementChild as HTMLElement)
    for (const slot of slots) expect(slot.style.minHeight).toContain("--ui-font-size")
    expect(slots[0].textContent?.trim()).toBe("")
    expect(slots[1].textContent?.trim()).toBe("太短")
    a2ui.store.dispose()
  })

  it("协议写了形态却不生效的字段，由渲染层补最小几何：caption / borderless / Image variant / Video", async () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["note", "act", "avatar", "clip"] },
        { id: "note", component: "Text", text: "备注", variant: "caption" },
        {
          id: "act",
          component: "Button",
          child: "actLabel",
          variant: "borderless",
          action: { event: { name: "cancel" } },
        },
        { id: "actLabel", component: "Text", text: "取消" },
        { id: "avatar", component: "Image", url: "https://example.com/i.png", description: "头像", variant: "avatar" },
        { id: "clip", component: "Video", url: "https://example.com/v.mp4" },
      ]),
    )
    await nextTick()

    // caption 在 ui-sdk 里没有对应字号档，靠渲染层跟底座的小字对齐。
    const note = view.container.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(note.getAttribute("data-variant")).toBe("caption")
    expect(note.style.fontSize).toContain("--a2ui-text-caption-font-size")
    expect(note.style.color).toContain("--a2ui-text-caption-color")

    // borderless 只能由渲染层补：ui-sdk 没有 ghost 变体，属性写了也没有样式。
    const button = view.getByRole("button") as HTMLElement
    expect(button.style.padding).toContain("--a2ui-button-borderless-padding")
    expect(button.style.background).toContain("--a2ui-button-borderless-background")

    // Image 的 variant 是协议字段：不给尺寸就只有一张满宽大图。
    const image = view.getByAltText("头像") as HTMLElement
    expect(image.style.width).toContain("--a2ui-image-avatar-size")
    expect(image.style.borderRadius).toBe("50%")

    // <video> 默认是 inline 元素，不撑满还留基线缝。
    const video = view.container.querySelector("video") as HTMLElement
    expect(video.style.display).toBe("block")
    expect(video.style.width).toContain("--a2ui-video-width")
    a2ui.store.dispose()
  })
})
