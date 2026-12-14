import { TestBed } from "@angular/core/testing"
import { afterEach, describe, expect, it } from "vitest"
import { toWireMessage } from "@ui-sdk-a2ui/core"
import { byComponent, click, mountSurface } from "./test-utils"

afterEach(() => {
  TestBed.resetTestingModule()
})

describe("交互组件", () => {
  it("Button 派发 action：onAction + onOutbound，toWireMessage 是 version 1.0 信封", () => {
    const { renderer, fixture, actions, outbound } = mountSurface([
      { id: "root", component: "Button", child: "label", action: { event: { name: "submit" } } },
      { id: "label", component: "Text", text: "提交" },
    ])

    click(fixture.nativeElement.querySelector("button") as HTMLElement)

    expect(actions).toHaveLength(1)
    expect(actions[0].name).toBe("submit")
    expect(actions[0].sourceComponentId).toBe("root")
    expect(actions[0].surfaceId).toBe("main")

    expect(outbound).toHaveLength(1)
    expect(outbound[0].type).toBe("action")
    const wire = toWireMessage(outbound[0])
    expect(wire.version).toBe("1.0")
    expect((wire.action as { name: string }).name).toBe("submit")
    expect((wire.action as { surfaceId: string }).surfaceId).toBe("main")
    renderer.store.dispose()
  })

  it("Tabs 默认第一页，点标签换页", () => {
    const { renderer, fixture, flush } = mountSurface([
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

    const tabs = [...fixture.nativeElement.querySelectorAll('[role="tab"]')] as HTMLElement[]
    expect(tabs[0].getAttribute("aria-selected")).toBe("true")
    expect(fixture.nativeElement.textContent).toContain("概览内容")
    expect(fixture.nativeElement.textContent).not.toContain("详情内容")

    click(tabs[1])
    flush()
    expect(fixture.nativeElement.textContent).toContain("详情内容")
    renderer.store.dispose()
  })

  it("Modal 点 trigger 打开弹窗，@accessibility.label 成为可访问名", () => {
    const { renderer, fixture, flush } = mountSurface([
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

    const wrapper = byComponent(fixture.nativeElement, "Modal") as HTMLElement
    expect(wrapper.getAttribute("data-a2ui-part")).toBe("trigger")

    // 关闭态的内容仍在 DOM 里（Dialog 的常驻结构），用 `hidden` 表达不可见。
    const content = document.querySelector('[data-slot="dialog-content"]') as HTMLElement
    expect(content.hasAttribute("hidden")).toBe(true)

    click(wrapper)
    flush()
    expect(content.hasAttribute("hidden")).toBe(false)
    expect(content.getAttribute("role")).toBe("dialog")

    // jsdom 没有 Popover API，弹窗内部按 UA 样式是 display:none，getByRole 看不见；
    // 与 Vue / React 版一致，改用 DOM 钩子断言可访问名与关闭按钮。
    expect(content.getAttribute("aria-label")).toBe("确认对话框")
    const close = document.querySelector('[data-a2ui-part="close"]') as HTMLElement
    expect(close.getAttribute("aria-label")).toBe("Close")

    click(close)
    flush()
    expect(content.hasAttribute("hidden")).toBe(true)
    renderer.store.dispose()
  })

  it("List 只让主轴滚动，Card 渲染唯一子节点", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Column", children: ["list"] },
      { id: "list", component: "List", direction: "horizontal", children: ["card"] },
      { id: "card", component: "Card", child: "inside" },
      { id: "inside", component: "Text", text: "卡片内容" },
    ])

    const list = byComponent(fixture.nativeElement, "List") as HTMLElement
    expect(list.style.overflowX).toBe("auto")
    expect(list.style.overflowY).toBe("hidden")
    expect(fixture.nativeElement.textContent).toContain("卡片内容")
    renderer.store.dispose()
  })
})
