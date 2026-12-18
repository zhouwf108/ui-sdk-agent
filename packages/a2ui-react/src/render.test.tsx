import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { ICON_PATHS, UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiAction, A2uiIssue, A2uiMessage } from "@ui-sdk-a2ui/core"
import { A2uiSurface } from "./A2uiSurface"
import { createA2ui } from "./install"

afterEach(cleanup)

function surfaceMessages(components: unknown[], dataModel: Record<string, unknown> = {}) {
  return [
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ] as A2uiMessage[]
}

function mountSurface(messages: A2uiMessage[], options: Record<string, unknown> = {}) {
  const actions: A2uiAction[] = []
  const errors: A2uiIssue[] = []
  const a2ui = createA2ui({
    ...options,
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
  })
  const view = render(
    <a2ui.Provider>
      <A2uiSurface surfaceId="main" />
    </a2ui.Provider>,
  )
  act(() => {
    a2ui.process(messages)
  })
  return { a2ui, view, actions, errors }
}

describe("A2uiSurface 渲染", () => {
  it("Text / Column / Button 各自落到正确的 DOM", () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["title", "action"], justify: "center", align: "stretch" },
        { id: "title", component: "Text", text: "Hello A2UI", variant: "body" },
        { id: "action", component: "Button", child: "label", variant: "primary", action: { event: { name: "submit" } } },
        { id: "label", component: "Text", text: "Submit" },
      ]),
    )

    const column = view.container.querySelector('[data-a2ui-component="Column"]') as HTMLElement
    expect(column).toBeTruthy()
    expect(column.style.display).toBe("flex")
    expect(column.style.flexDirection).toBe("column")
    expect(column.style.justifyContent).toBe("center")
    expect(column.style.alignItems).toBe("stretch")

    const text = view.container.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.textContent).toBe("Hello A2UI")
    expect(text.getAttribute("data-variant")).toBe("body")

    const button = view.container.querySelector('[data-a2ui-component="Button"]') as HTMLElement
    expect(button.getAttribute("data-variant")).toBe("solid")
    // 标签必须继承按钮前景色，且不参与布局
    const label = button.querySelector('[data-a2ui-part="label"]') as HTMLElement
    expect(label.style.color).toBe("inherit")
    expect(label.style.display).toBe("contents")

    a2ui.store.dispose()
  })

  it("weight 变成 flex-grow，caption 走 data-variant", () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Row", children: ["a", "b"] },
        { id: "a", component: "Text", text: "left", weight: 1 },
        { id: "b", component: "Text", text: "note", variant: "caption", weight: 2 },
      ]),
    )

    const texts = view.container.querySelectorAll('[data-a2ui-component="Text"]')
    expect((texts[0] as HTMLElement).style.flexGrow).toBe("1")
    expect((texts[1] as HTMLElement).style.flexGrow).toBe("2")
    expect((texts[1] as HTMLElement).getAttribute("data-variant")).toBe("caption")

    a2ui.store.dispose()
  })

  it("Icon 内置枚举画描边路径，svgPath 直传走填充", () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["home", "custom"] },
        { id: "home", component: "Icon", name: "home" },
        { id: "custom", component: "Icon", name: { svgPath: "M1 1h20" } },
      ]),
    )

    const icons = view.container.querySelectorAll('[data-a2ui-component="Icon"]')
    expect(icons).toHaveLength(2)
    expect(icons[0].getAttribute("aria-hidden")).toBe("true")
    expect(icons[0].getAttribute("fill")).toBe("none")
    expect(icons[0].querySelector("path")?.getAttribute("d")).toBe(ICON_PATHS.home)
    expect(icons[1].getAttribute("fill")).toBe("currentColor")
    expect(icons[1].querySelector("path")?.getAttribute("d")).toBe("M1 1h20")

    a2ui.store.dispose()
  })

  it("媒体 URL 过 scheme 白名单：javascript: 不生成属性", () => {
    const { a2ui, view } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["bad", "ok"] },
        { id: "bad", component: "Image", url: "javascript:alert(1)", description: "bad" },
        { id: "ok", component: "Image", url: "https://example.com/a.png", description: "ok" },
      ]),
    )

    const images = view.container.querySelectorAll("img")
    expect(images).toHaveLength(1)
    expect(images[0].getAttribute("src")).toBe("https://example.com/a.png")
    expect(images[0].getAttribute("alt")).toBe("ok")
    expect(view.container.querySelector("[data-a2ui-invalid-media]")).toBeTruthy()

    a2ui.store.dispose()
  })

  it("schema 拒绝未知图标名时整条 createSurface 被拒，surface 不半渲染", () => {
    const { a2ui, view, errors } = mountSurface(
      surfaceMessages([
        { id: "root", component: "Column", children: ["bad", "after"] },
        { id: "bad", component: "Icon", name: "noSuchIcon" },
        { id: "after", component: "Text", text: "after" },
      ]),
    )

    expect(errors[0]?.code).toBe("VALIDATION_FAILED")
    expect(view.container.querySelector("[data-a2ui-surface]")?.innerHTML).toBe("")
    a2ui.store.dispose()
  })
})

describe("最小几何", () => {
  it("间距、卡片、错误槽都由渲染层兜底", () => {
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

    const columns = view.container.querySelectorAll('[data-a2ui-component="Column"]')
    for (const column of Array.from(columns) as HTMLElement[]) {
      expect(column.style.gap).toContain("--a2ui-gap")
    }

    const card = view.container.querySelector('[data-a2ui-component="Card"]') as HTMLElement
    const cardStyle = card.getAttribute("style") ?? ""
    expect(cardStyle).toContain("--a2ui-card-padding")
    expect(cardStyle).toContain("--a2ui-card-border-color")

    const fields = card.querySelectorAll('[data-a2ui-component="TextField"]')
    const slots = Array.from(fields).map((field) => field.lastElementChild as HTMLElement)
    for (const slot of slots) expect(slot.style.minHeight).toContain("--ui-font-size")
    expect(slots[0].textContent?.trim()).toBe("")
    expect(slots[1].textContent?.trim()).toBe("太短")
    a2ui.store.dispose()
  })

  it("协议写了形态却不生效的字段，由渲染层补最小几何", () => {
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

    const note = view.container.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(note.getAttribute("data-variant")).toBe("caption")
    expect(note.style.fontSize).toContain("--a2ui-text-caption-font-size")

    const button = view.getByRole("button") as HTMLElement
    expect(button.style.padding).toContain("--a2ui-button-borderless-padding")

    const image = view.getByAltText("头像") as HTMLElement
    expect(image.style.width).toContain("--a2ui-image-avatar-size")
    expect(image.style.borderRadius).toBe("50%")

    const video = view.container.querySelector("video") as HTMLElement
    expect(video.style.display).toBe("block")
    expect(video.style.width).toContain("--a2ui-video-width")
    a2ui.store.dispose()
  })
})
