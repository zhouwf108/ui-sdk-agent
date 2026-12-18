import { afterEach, describe, expect, it } from "vitest"
import { destroySurface, flush, mountSurface } from "./test-helpers"
import type { NodeJson } from "./test-helpers"

afterEach(() => {
  document.body.replaceChildren()
})

interface RenderCase {
  name: string
  components: NodeJson[]
  /** 这个组件应该创建的上游自定义元素；纯 DOM 组件为 `null`。 */
  ui: string | null
}

const CASES: RenderCase[] = [
  { name: "Text", components: [{ id: "root", component: "Text", text: "hello" }], ui: null },
  {
    name: "Image",
    components: [{ id: "root", component: "Image", url: "https://example.com/a.png", description: "a" }],
    ui: null,
  },
  { name: "Icon", components: [{ id: "root", component: "Icon", name: "home" }], ui: null },
  {
    name: "Video",
    components: [{ id: "root", component: "Video", url: "https://example.com/a.mp4" }],
    ui: null,
  },
  {
    name: "AudioPlayer",
    components: [{ id: "root", component: "AudioPlayer", url: "https://example.com/a.mp3", description: "a" }],
    ui: null,
  },
  { name: "Row", components: [{ id: "root", component: "Row", children: [] }], ui: null },
  { name: "Column", components: [{ id: "root", component: "Column", children: [] }], ui: null },
  { name: "List", components: [{ id: "root", component: "List", children: [] }], ui: null },
  { name: "Card", components: [{ id: "root", component: "Card", child: "inside" }, { id: "inside", component: "Text", text: "x" }], ui: null },
  {
    name: "Tabs",
    components: [
      { id: "root", component: "Tabs", tabs: [{ title: "A", child: "panelA" }] },
      { id: "panelA", component: "Text", text: "panel" },
    ],
    ui: "ui-tabs",
  },
  {
    name: "Modal",
    components: [
      { id: "root", component: "Modal", trigger: "open", content: "body" },
      { id: "open", component: "Text", text: "open" },
      { id: "body", component: "Text", text: "body" },
    ],
    ui: "ui-dialog",
  },
  { name: "Divider", components: [{ id: "root", component: "Divider", axis: "horizontal" }], ui: "ui-separator" },
  {
    name: "Button",
    components: [
      { id: "root", component: "Button", child: "label", action: { event: { name: "go" } } },
      { id: "label", component: "Text", text: "go" },
    ],
    ui: "ui-button",
  },
  {
    name: "TextField",
    components: [{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }],
    ui: "ui-field",
  },
  {
    name: "CheckBox",
    components: [{ id: "root", component: "CheckBox", label: "Agree", value: { "@path": "/agree" } }],
    ui: "ui-checkbox",
  },
  {
    name: "ChoicePicker",
    components: [
      {
        id: "root",
        component: "ChoicePicker",
        label: "Plan",
        options: [{ label: "A", value: "a" }],
        value: { "@path": "/plan" },
      },
    ],
    ui: "ui-radio-group",
  },
  {
    name: "Slider",
    components: [{ id: "root", component: "Slider", label: "Volume", min: 0, max: 100, value: { "@path": "/volume" } }],
    ui: "ui-slider",
  },
  {
    name: "DateTimeInput",
    components: [{ id: "root", component: "DateTimeInput", label: "Date", enableDate: true, value: { "@path": "/date" } }],
    ui: "ui-date-input",
  },
]

function within(root: Element, selector: string): Element | null {
  if (root.matches(selector)) return root
  return root.querySelector(selector) ?? root.closest(selector)
}

describe("18 个 basic catalog 组件", () => {
  it("覆盖的数量与 catalog 声明一致", () => {
    expect(CASES).toHaveLength(18)
  })

  it.each(CASES)("$name 渲染根节点并创建上游元素", async ({ name, components, ui }) => {
    const mounted = mountSurface(components, { name: "Ada", agree: false, plan: [], volume: 30, date: "2026-12-18" })
    await flush()

    expect(mounted.errors).toEqual([])
    const root = mounted.target.querySelector(`[data-a2ui-component="${name}"]`)
    expect(root).toBeTruthy()
    expect(root?.getAttribute("data-a2ui-state")).toBe("resolved")
    if (ui) expect(within(root!, ui)).toBeTruthy()

    destroySurface(mounted)
  })

  it("Text 的 variant 与 weight 落到根节点", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "caption", variant: "caption", weight: 2 }])

    const root = mounted.target.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(root.textContent).toBe("caption")
    expect(root.getAttribute("data-variant")).toBe("caption")
    expect(root.style.flexGrow).toBe("2")

    destroySurface(mounted)
  })

  it("Icon 内置枚举走描边，agent 直传的 svgPath 走填充", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["home", "custom"] },
      { id: "home", component: "Icon", name: "home" },
      { id: "custom", component: "Icon", name: { svgPath: "M1 1h20" } },
    ])

    const icons = mounted.target.querySelectorAll('[data-a2ui-component="Icon"]')
    expect(icons).toHaveLength(2)
    expect(icons[0].getAttribute("aria-hidden")).toBe("true")
    expect(icons[0].getAttribute("fill")).toBe("none")
    expect(icons[0].querySelector("path")?.getAttribute("d")).toBeTruthy()
    expect(icons[1].getAttribute("fill")).toBe("currentColor")
    expect(icons[1].querySelector("path")?.getAttribute("d")).toBe("M1 1h20")

    destroySurface(mounted)
  })

  it("媒体 URL 过白名单：javascript: 不写入属性，只留占位标记", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["bad", "good"] },
      { id: "bad", component: "Image", url: "javascript:alert(1)", description: "bad" },
      { id: "good", component: "Image", url: "https://example.com/a.png", description: "good" },
    ])

    const images = mounted.target.querySelectorAll('[data-a2ui-component="Image"]')
    expect(images).toHaveLength(2)
    expect(images[0].querySelector("img")?.getAttribute("src")).toBeNull()
    expect(images[0].hasAttribute("hidden")).toBe(true)
    expect(images[0].hasAttribute("data-a2ui-invalid-media")).toBe(true)
    expect(images[1].querySelector("img")?.getAttribute("src")).toBe("https://example.com/a.png")
    expect(images[1].querySelector("img")?.getAttribute("alt")).toBe("good")

    destroySurface(mounted)
  })

  it("未注册的组件名留占位，兄弟节点照常渲染", async () => {
    const mounted = mountSurface(
      [
        { id: "root", component: "Column", children: ["spark", "text"] },
        { id: "spark", component: "Sparkline", data: [1, 2] },
        { id: "text", component: "Text", text: "after" },
      ],
      {},
      { strict: false },
    )
    await flush()

    const placeholder = mounted.target.querySelector("[data-a2ui-unknown]")
    expect(placeholder?.getAttribute("data-a2ui-type")).toBe("Sparkline")
    expect(mounted.target.textContent).toContain("after")

    destroySurface(mounted)
  })

  it("weight → flex-grow，兄弟节点各自独立", () => {
    const mounted = mountSurface([
      { id: "root", component: "Row", children: ["a", "b"] },
      { id: "a", component: "Text", text: "left", weight: 1 },
      { id: "b", component: "Text", text: "right", variant: "caption", weight: 3 },
    ])

    const texts = mounted.target.querySelectorAll('[data-a2ui-component="Text"]')
    expect((texts[0] as HTMLElement).style.flexGrow).toBe("1")
    expect((texts[1] as HTMLElement).style.flexGrow).toBe("3")
    expect((texts[1] as HTMLElement).getAttribute("data-variant")).toBe("caption")

    destroySurface(mounted)
  })

  it("List 只让主轴滚动，Card 渲染唯一子节点", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["list"] },
      { id: "list", component: "List", direction: "horizontal", children: ["card"] },
      { id: "card", component: "Card", child: "inside" },
      { id: "inside", component: "Text", text: "卡片内容" },
    ])

    const list = mounted.target.querySelector('[data-a2ui-component="List"]') as HTMLElement
    expect(list.style.overflowX).toBe("auto")
    expect(list.style.overflowY).toBe("hidden")
    expect(mounted.target.textContent).toContain("卡片内容")

    destroySurface(mounted)
  })

  it("间距、卡片、错误槽都由渲染层兜底", () => {
    const mounted = mountSurface(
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
    )

    for (const column of Array.from(mounted.target.querySelectorAll('[data-a2ui-component="Column"]'))) {
      expect((column as HTMLElement).style.gap).toContain("--a2ui-gap")
    }

    const card = mounted.target.querySelector('[data-a2ui-component="Card"]') as HTMLElement
    const cardStyle = card.getAttribute("style") ?? ""
    expect(cardStyle).toContain("--a2ui-card-padding")
    expect(cardStyle).toContain("--a2ui-card-border-color")

    // 错误槽常驻：没报错的那个用 visibility 藏起来，报错的填文案，高度都不变。
    const errors = Array.from(card.querySelectorAll("ui-field-error")) as HTMLElement[]
    for (const error of errors) expect(error.style.minHeight).toContain("--ui-font-size")
    expect(errors[0].textContent).toBe("")
    expect(errors[0].style.visibility).toBe("hidden")
    expect(errors[1].textContent).toBe("太短")
    expect(errors[1].style.visibility).toBe("")

    destroySurface(mounted)
  })
})

describe("surface 生命周期", () => {
  it("mount 挂出的 div 带 data-a2ui-surface / data-surface-id", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "hi" }])

    expect(mounted.surface()?.getAttribute("data-surface-id")).toBe("main")
    expect(mounted.target.firstElementChild?.getAttribute("data-a2ui-surface")).toBe("")
    expect(mounted.surface()?.textContent).toBe("hi")

    destroySurface(mounted)
  })

  it("deleteSurface 清空挂载点", async () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "hi" }])
    const surface = mounted.surface()!

    mounted.a2ui.process([{ version: "1.0", deleteSurface: { surfaceId: "main" } }])
    await flush()

    expect(mounted.a2ui.store.hasSurface("main")).toBe(false)
    expect(surface.innerHTML).toBe("")
    expect(mounted.target.textContent).toBe("")

    destroySurface(mounted)
  })

  it("卸载清掉 DOM 与 effect：之后的 dataModel 更新不再触碰旧节点", async () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "before" }], {}, {}, "main")
    const surface = mounted.surface()!
    const text = surface.querySelector('[data-a2ui-component="Text"]')!

    mounted.unmount()
    expect(surface.isConnected).toBe(false)
    expect(mounted.target.innerHTML).toBe("")

    mounted.a2ui.process([
      { version: "1.0", updateDataModel: { surfaceId: "main", path: "/unused", value: 1 } },
    ])
    await flush()
    expect(text.textContent).toBe("before")

    // 同一个 surface 还能重新挂载：卸载只清订阅，不 dispose store。
    const unmountAgain = mounted.a2ui.mount("main", mounted.target)
    expect(mounted.target.querySelector("[data-a2ui-surface]")).toBeTruthy()
    unmountAgain()
    mounted.a2ui.store.dispose()
    mounted.target.remove()
  })

  it("createSurface 返回可自行插入文档的元素，destroy() 真正清理", async () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "detached" }])
    const { a2ui } = mounted
    mounted.unmount()

    const element = a2ui.createSurface("main")
    expect(element.getAttribute("data-a2ui-surface")).toBe("")
    expect(typeof element.destroy).toBe("function")
    document.body.append(element)
    await flush()
    expect(element.textContent).toBe("detached")

    element.destroy()
    expect(element.isConnected).toBe(false)
    a2ui.store.dispose()
    mounted.target.remove()
  })
})
