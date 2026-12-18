import { describe, expect, it } from "vitest"
import { ICON_PATHS, type A2uiMessage } from "@ui-sdk-a2ui/core"
import { mountSurface, process } from "./test-utils"

describe("A2uiSurface 渲染", () => {
  it("basic catalog 的 18 个组件都落到带 data-a2ui-component 的根节点", () => {
    const mounted = mountSurface([
      {
        id: "root",
        component: "Column",
        children: [
          "text",
          "image",
          "icon",
          "video",
          "audio",
          "row",
          "list",
          "card",
          "tabs",
          "modal",
          "divider",
          "button",
          "textfield",
          "checkbox",
          "choice",
          "slider",
          "date",
        ],
      },
      { id: "text", component: "Text", text: "Hello A2UI" },
      { id: "image", component: "Image", url: "https://example.com/a.png", description: "预览图" },
      { id: "icon", component: "Icon", name: "home" },
      { id: "video", component: "Video", url: "https://example.com/v.mp4" },
      { id: "audio", component: "AudioPlayer", url: "https://example.com/a.mp3", description: "示例音频" },
      { id: "row", component: "Row", children: ["rowText"] },
      { id: "rowText", component: "Text", text: "行内文字" },
      { id: "list", component: "List", children: ["listText"] },
      { id: "listText", component: "Text", text: "列表项" },
      { id: "card", component: "Card", child: "cardText" },
      { id: "cardText", component: "Text", text: "卡片" },
      { id: "tabs", component: "Tabs", tabs: [{ title: "概览", child: "tabText" }] },
      { id: "tabText", component: "Text", text: "标签页内容" },
      { id: "modal", component: "Modal", trigger: "trigger", content: "body" },
      { id: "trigger", component: "Text", text: "打开" },
      { id: "body", component: "Text", text: "弹窗" },
      { id: "divider", component: "Divider" },
      { id: "button", component: "Button", child: "buttonLabel", action: { event: { name: "submit" } } },
      { id: "buttonLabel", component: "Text", text: "提交" },
      { id: "textfield", component: "TextField", label: "名称", value: { "@path": "/name" } },
      { id: "checkbox", component: "CheckBox", label: "同意", value: { "@path": "/agree" } },
      {
        id: "choice",
        component: "ChoicePicker",
        label: "方案",
        options: [{ label: "月付", value: "monthly" }],
        value: { "@path": "/plan" },
      },
      { id: "slider", component: "Slider", label: "预算", min: 0, max: 100, value: { "@path": "/budget" } },
      {
        id: "date",
        component: "DateTimeInput",
        label: "日期",
        enableDate: true,
        value: { "@path": "/date" },
      },
    ])

    const names = [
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
    expect(mounted.errors, JSON.stringify(mounted.errors)).toEqual([])
    for (const name of names) {
      expect(mounted.host.querySelector(`[data-a2ui-component="${name}"]`), name).toBeTruthy()
    }

    // data-a2ui-state 与 component 同根，宿主可据此选样式
    const text = mounted.host.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.getAttribute("data-a2ui-state")).toBe("resolved")
    mounted.unmount()
  })

  it("Column / Row 的布局属性走 kebab-case 内联样式", () => {
    const mounted = mountSurface([
      {
        id: "root",
        component: "Column",
        children: ["row"],
        justify: "center",
        align: "stretch",
      },
      { id: "row", component: "Row", children: ["a"], justify: "spaceBetween" },
      { id: "a", component: "Text", text: "left" },
    ])

    const column = mounted.host.querySelector('[data-a2ui-component="Column"]') as HTMLElement
    expect(column.style.display).toBe("flex")
    expect(column.style.flexDirection).toBe("column")
    expect(column.style.justifyContent).toBe("center")
    expect(column.style.alignItems).toBe("stretch")

    const row = mounted.host.querySelector('[data-a2ui-component="Row"]') as HTMLElement
    expect(row.style.flexDirection).toBe("row")
    expect(row.style.justifyContent).toBe("space-between")
    mounted.unmount()
  })

  it("weight 变成 flex-grow，caption 走 data-variant", () => {
    const mounted = mountSurface([
      { id: "root", component: "Row", children: ["a", "b"] },
      { id: "a", component: "Text", text: "left", weight: 1 },
      { id: "b", component: "Text", text: "note", variant: "caption", weight: 2 },
    ])

    const texts = mounted.host.querySelectorAll('[data-a2ui-component="Text"]')
    expect((texts[0] as HTMLElement).style.flexGrow).toBe("1")
    expect((texts[1] as HTMLElement).style.flexGrow).toBe("2")
    expect((texts[1] as HTMLElement).getAttribute("data-variant")).toBe("caption")
    mounted.unmount()
  })

  it("Icon 内置枚举画描边路径，svgPath 直传走填充", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["home", "custom"] },
      { id: "home", component: "Icon", name: "home" },
      { id: "custom", component: "Icon", name: { svgPath: "M1 1h20" } },
    ])

    const icons = mounted.host.querySelectorAll('[data-a2ui-component="Icon"]')
    expect(icons).toHaveLength(2)
    expect(icons[0].getAttribute("aria-hidden")).toBe("true")
    expect(icons[0].getAttribute("fill")).toBe("none")
    expect(icons[0].querySelector("path")?.getAttribute("d")).toBe(ICON_PATHS.home)
    expect(icons[1].getAttribute("fill")).toBe("currentColor")
    expect(icons[1].querySelector("path")?.getAttribute("d")).toBe("M1 1h20")
    mounted.unmount()
  })

  it("媒体 URL 过 scheme 白名单：javascript: 不生成属性", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["bad", "ok"] },
      { id: "bad", component: "Image", url: "javascript:alert(1)", description: "bad" },
      { id: "ok", component: "Image", url: "https://example.com/a.png", description: "ok" },
    ])

    const images = mounted.host.querySelectorAll("img")
    expect(images).toHaveLength(1)
    expect(images[0].getAttribute("src")).toBe("https://example.com/a.png")
    expect(images[0].getAttribute("alt")).toBe("ok")
    expect(mounted.host.querySelector("[data-a2ui-invalid-media]")).toBeTruthy()
    mounted.unmount()
  })

  it("未注册类型只占位，不打断兄弟节点", () => {
    const mounted = mountSurface(
      [
        { id: "root", component: "Column", children: ["unknown", "after"] },
        { id: "unknown", component: "MysteryWidget", title: "x" },
        { id: "after", component: "Text", text: "after" },
      ],
      {},
      { strict: false },
    )

    const placeholder = mounted.host.querySelector("[data-a2ui-unknown]") as HTMLElement
    expect(placeholder).toBeTruthy()
    expect(placeholder.getAttribute("data-a2ui-type")).toBe("MysteryWidget")
    expect(placeholder.hasAttribute("hidden")).toBe(true)
    expect(mounted.host.textContent).toContain("after")
    mounted.unmount()
  })

  it("deleteSurface 之后清空 surface", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "before" }])
    expect(mounted.host.textContent).toContain("before")

    process(mounted.a2ui, [{ version: "1.0", deleteSurface: { surfaceId: "main" } }] as A2uiMessage[])
    expect(mounted.host.querySelector("[data-a2ui-surface]")?.innerHTML).toBe("")
    mounted.unmount()
  })

  it("schema 拒绝未知图标名时整条 createSurface 被拒，surface 不半渲染", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["bad", "after"] },
      { id: "bad", component: "Icon", name: "noSuchIcon" },
      { id: "after", component: "Text", text: "after" },
    ])

    expect(mounted.errors[0]?.code).toBe("VALIDATION_FAILED")
    expect(mounted.host.querySelector("[data-a2ui-surface]")?.innerHTML).toBe("")
    mounted.unmount()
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

    const columns = mounted.host.querySelectorAll('[data-a2ui-component="Column"]')
    for (const column of Array.from(columns) as HTMLElement[]) {
      expect(column.style.gap).toContain("--a2ui-gap")
    }

    const card = mounted.host.querySelector('[data-a2ui-component="Card"]') as HTMLElement
    const cardStyle = card.getAttribute("style") ?? ""
    expect(cardStyle).toContain("--a2ui-card-padding")
    expect(cardStyle).toContain("--a2ui-card-border-color")

    const fields = card.querySelectorAll('[data-a2ui-component="TextField"]')
    const slots = Array.from(fields).map((field) => field.lastElementChild as HTMLElement)
    for (const slot of slots) expect(slot.style.minHeight).toContain("--ui-font-size")
    expect(slots[0].textContent?.trim()).toBe("")
    expect(slots[1].textContent?.trim()).toBe("太短")
    mounted.unmount()
  })

  it("协议写了形态却不生效的字段，由渲染层补最小几何", () => {
    const mounted = mountSurface([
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
    ])

    const note = mounted.host.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(note.getAttribute("data-variant")).toBe("caption")
    expect(note.style.fontSize).toContain("--a2ui-text-caption-font-size")

    const button = mounted.host.querySelector("button") as HTMLElement
    expect(button.style.padding).toContain("--a2ui-button-borderless-padding")

    const image = mounted.host.querySelector("img") as HTMLElement
    expect(image.style.width).toContain("--a2ui-image-avatar-size")
    expect(image.style.borderRadius).toBe("50%")

    const video = mounted.host.querySelector("video") as HTMLElement
    expect(video.style.display).toBe("block")
    expect(video.style.width).toContain("--a2ui-video-width")
    mounted.unmount()
  })
})
