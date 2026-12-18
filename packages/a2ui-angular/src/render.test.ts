import { TestBed } from "@angular/core/testing"
import { afterEach, describe, expect, it } from "vitest"
import { ICON_PATHS } from "@ui-sdk-a2ui/core"
import { allByComponent, byComponent, mountSurface } from "./test-utils"

afterEach(() => {
  TestBed.resetTestingModule()
})

describe("A2uiSurface 渲染", () => {
  it("Text / Column / Button 各自落到正确的 DOM", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Column", children: ["title", "action"], justify: "center", align: "stretch" },
      { id: "title", component: "Text", text: "Hello A2UI", variant: "body" },
      { id: "action", component: "Button", child: "label", variant: "primary", action: { event: { name: "submit" } } },
      { id: "label", component: "Text", text: "Submit" },
    ])

    const column = byComponent(fixture.nativeElement, "Column") as HTMLElement
    expect(column).toBeTruthy()
    expect(column.style.display).toBe("flex")
    expect(column.style.flexDirection).toBe("column")
    expect(column.style.justifyContent).toBe("center")
    expect(column.style.alignItems).toBe("stretch")

    const text = byComponent(fixture.nativeElement, "Text") as HTMLElement
    expect(text.textContent).toBe("Hello A2UI")
    expect(text.getAttribute("data-variant")).toBe("body")
    expect(text.getAttribute("data-a2ui-state")).toBe("resolved")

    const button = byComponent(fixture.nativeElement, "Button") as HTMLElement
    expect(button.getAttribute("data-variant")).toBe("solid")
    // 标签必须继承按钮前景色，且不参与布局
    const label = button.querySelector('[data-a2ui-part="label"]') as HTMLElement
    expect(label.style.color).toBe("inherit")
    expect(label.style.display).toBe("contents")

    renderer.store.dispose()
  })

  it("weight 变成 flex-grow，caption 走 data-variant", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Row", children: ["a", "b"] },
      { id: "a", component: "Text", text: "left", weight: 1 },
      { id: "b", component: "Text", text: "note", variant: "caption", weight: 2 },
    ])

    const texts = allByComponent(fixture.nativeElement, "Text")
    expect(texts[0].style.flexGrow).toBe("1")
    expect(texts[1].style.flexGrow).toBe("2")
    expect(texts[1].getAttribute("data-variant")).toBe("caption")

    renderer.store.dispose()
  })

  it("catalog 里的 18 个组件都能渲染出 data-a2ui-component 根节点", () => {
    const options = [
      { label: "月付", value: "monthly" },
      { label: "年付", value: "yearly" },
    ]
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
    const components: unknown[] = [
      { id: "root", component: "Column", children: names.map((name) => `n${name}`) },
      { id: "leaf", component: "Text", text: "leaf" },
      { id: "nText", component: "Text", text: "text" },
      { id: "nImage", component: "Image", url: "https://example.com/a.png", description: "cover" },
      { id: "nIcon", component: "Icon", name: "home" },
      { id: "nVideo", component: "Video", url: "https://example.com/a.mp4" },
      { id: "nAudioPlayer", component: "AudioPlayer", url: "https://example.com/a.mp3", description: "theme" },
      { id: "nRow", component: "Row", children: ["leaf"] },
      { id: "nColumn", component: "Column", children: ["leaf"] },
      { id: "nList", component: "List", children: ["leaf"] },
      { id: "nCard", component: "Card", child: "leaf" },
      { id: "nTabs", component: "Tabs", tabs: [{ title: "概览", child: "leaf" }] },
      { id: "nModal", component: "Modal", trigger: "leaf", content: "leaf" },
      { id: "nDivider", component: "Divider" },
      { id: "nButton", component: "Button", child: "leaf", action: { event: { name: "go" } } },
      { id: "nTextField", component: "TextField", label: "Name", value: { "@path": "/name" } },
      { id: "nCheckBox", component: "CheckBox", label: "订阅", value: { "@path": "/flag" } },
      {
        id: "nChoicePicker",
        component: "ChoicePicker",
        label: "Plan",
        options,
        value: { "@path": "/plan" },
        variant: "mutuallyExclusive",
      },
      { id: "nSlider", component: "Slider", label: "Volume", value: { "@path": "/volume" }, min: 0, max: 10 },
      { id: "nDateTimeInput", component: "DateTimeInput", label: "日期", value: { "@path": "/day" }, enableDate: true },
    ]

    const { renderer, fixture } = mountSurface(components, {
      name: "Ada",
      flag: true,
      plan: ["monthly"],
      volume: 3,
      day: "2026-01-01",
    })

    expect(fixture.nativeElement.querySelector('[data-a2ui-surface][data-surface-id="main"]')).toBeTruthy()
    for (const name of names) {
      expect(byComponent(fixture.nativeElement, name), `组件 ${name} 未渲染`).toBeTruthy()
    }

    renderer.store.dispose()
  })

  it("Icon 内置枚举画描边路径，svgPath 直传走填充", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Column", children: ["home", "custom"] },
      { id: "home", component: "Icon", name: "home" },
      { id: "custom", component: "Icon", name: { svgPath: "M1 1h20" } },
    ])

    const icons = allByComponent(fixture.nativeElement, "Icon")
    expect(icons).toHaveLength(2)
    expect(icons[0].getAttribute("aria-hidden")).toBe("true")
    expect(icons[0].getAttribute("fill")).toBe("none")
    expect(icons[0].querySelector("path")?.getAttribute("d")).toBe(ICON_PATHS.home)
    expect(icons[1].getAttribute("fill")).toBe("currentColor")
    expect(icons[1].querySelector("path")?.getAttribute("d")).toBe("M1 1h20")

    renderer.store.dispose()
  })

  it("媒体 URL 过 scheme 白名单：javascript: 不生成属性", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Column", children: ["bad", "ok"] },
      { id: "bad", component: "Image", url: "javascript:alert(1)", description: "bad" },
      { id: "ok", component: "Image", url: "https://example.com/a.png", description: "ok" },
    ])

    const images = fixture.nativeElement.querySelectorAll("img")
    expect(images).toHaveLength(1)
    expect(images[0].getAttribute("src")).toBe("https://example.com/a.png")
    expect(images[0].getAttribute("alt")).toBe("ok")
    expect(fixture.nativeElement.querySelector("[data-a2ui-invalid-media]")).toBeTruthy()

    renderer.store.dispose()
  })

  it("未注册的组件类型只留占位，不影响兄弟节点", () => {
    const { renderer, fixture } = mountSurface(
      [
        { id: "root", component: "Column", children: ["mystery", "after"] },
        { id: "mystery", component: "TotallyUnknown", text: "?" },
        { id: "after", component: "Text", text: "after" },
      ],
      {},
      // 放开结构校验：未知组件仍会建节点，但状态是 unknown-type。
      { strict: false },
    )

    const unknown = fixture.nativeElement.querySelector("[data-a2ui-unknown]") as HTMLElement
    expect(unknown).toBeTruthy()
    expect(unknown.getAttribute("data-a2ui-type")).toBe("TotallyUnknown")
    expect(unknown.hasAttribute("hidden")).toBe(true)
    expect(byComponent(fixture.nativeElement, "Text")?.textContent).toBe("after")

    renderer.store.dispose()
  })

  it("deleteSurface 之后 surface 清空", () => {
    const { renderer, fixture, flush } = mountSurface([
      { id: "root", component: "Text", text: "bye" },
    ])

    expect(byComponent(fixture.nativeElement, "Text")).toBeTruthy()

    renderer.process([{ version: "1.0", deleteSurface: { surfaceId: "main" } }])
    flush()

    expect(byComponent(fixture.nativeElement, "Text")).toBeNull()
    expect(fixture.nativeElement.querySelector('[data-a2ui-surface]')?.textContent).toBe("")

    renderer.store.dispose()
  })

  it("schema 拒绝未知图标名时整条 createSurface 被拒，surface 不半渲染", () => {
    const { renderer, fixture, errors } = mountSurface([
      { id: "root", component: "Column", children: ["bad", "after"] },
      { id: "bad", component: "Icon", name: "noSuchIcon" },
      { id: "after", component: "Text", text: "after" },
    ])

    expect(errors[0]?.code).toBe("VALIDATION_FAILED")
    expect(fixture.nativeElement.querySelector('[data-a2ui-surface]')?.textContent).toBe("")
    renderer.store.dispose()
  })

  it("间距、卡片、错误槽都由渲染层兜底", () => {
    const { renderer, fixture } = mountSurface(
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

    for (const column of allByComponent(fixture.nativeElement, "Column")) {
      expect(column.style.gap).toContain("--a2ui-gap")
    }

    const card = byComponent(fixture.nativeElement, "Card") as HTMLElement
    const cardStyle = card.getAttribute("style") ?? ""
    expect(cardStyle).toContain("--a2ui-card-padding")
    expect(cardStyle).toContain("--a2ui-card-border-color")

    const fields = allByComponent(card, "TextField")
    const slots = fields.map((field) => field.lastElementChild as HTMLElement)
    for (const slot of slots) expect(slot.style.minHeight).toContain("--ui-font-size")
    expect(slots[0].textContent?.trim()).toBe("")
    expect(slots[1].textContent?.trim()).toBe("太短")
    renderer.store.dispose()
  })

  it("协议写了形态却不生效的字段，由渲染层补最小几何", () => {
    const { renderer, fixture } = mountSurface([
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

    const note = byComponent(fixture.nativeElement, "Text") as HTMLElement
    expect(note.getAttribute("data-variant")).toBe("caption")
    expect(note.style.fontSize).toContain("--a2ui-text-caption-font-size")

    const button = fixture.nativeElement.querySelector("button") as HTMLElement
    expect(button.style.padding).toContain("--a2ui-button-borderless-padding")

    const image = fixture.nativeElement.querySelector("img") as HTMLElement
    expect(image.style.width).toContain("--a2ui-image-avatar-size")
    expect(image.style.borderRadius).toBe("50%")

    const video = fixture.nativeElement.querySelector("video") as HTMLElement
    expect(video.style.display).toBe("block")
    expect(video.style.width).toContain("--a2ui-video-width")
    renderer.store.dispose()
  })
})
