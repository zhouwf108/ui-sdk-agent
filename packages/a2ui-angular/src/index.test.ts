import { describe, expect, it } from "vitest"
import * as a2ui from "../dist/index.js"

describe("公开入口", () => {
  it("导出渲染器、catalog 与组件注册表", () => {
    expect(typeof a2ui.createA2ui).toBe("function")
    expect(typeof a2ui.provideA2ui).toBe("function")
    expect(typeof a2ui.defineA2uiComponent).toBe("function")
    expect(a2ui.UI_SDK_CATALOG_ID).toContain("a2ui.org")
    expect(a2ui.uiSdkCatalog.components.size).toBe(18)
    expect(a2ui.uiSdkCatalogJson()).toHaveProperty("components.Text")
  })

  it("默认注册表覆盖 catalog 声明的全部组件", () => {
    const names = a2ui.builtinComponents.map((definition) => definition.name)
    expect(names).toEqual([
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
    ])
    // catalog 声明与实现必须同步：多一个或少一个都说明有组件被漏掉
    expect(names).toEqual([...a2ui.uiSdkCatalog.components.keys()])
    expect(a2ui.ICON_NAMES).toHaveLength(59)
  })

  it("createA2ui 返回 store / registry / provide 与三个投递方法", () => {
    const renderer = a2ui.createA2ui()
    expect(typeof renderer.provide).toBe("function")
    expect(typeof renderer.process).toBe("function")
    expect(typeof renderer.processAsync).toBe("function")
    expect(typeof renderer.mount).toBe("function")
    expect(renderer.registry.size).toBe(18)
    expect(renderer.store).toBeInstanceOf(a2ui.A2uiSurfaceStore)
    renderer.store.dispose()
  })

  it("provideA2ui 同时接受渲染器与选项", () => {
    const renderer = a2ui.createA2ui()
    expect(a2ui.provideA2ui(renderer)).toBeTruthy()
    expect(a2ui.provideA2ui({ strict: false })).toBeTruthy()
    renderer.store.dispose()
  })

  it("适配层符号齐全：surface / host / 指令 / 响应式桥 / 注入令牌", () => {
    expect(typeof a2ui.A2uiSurface).toBe("function")
    expect(typeof a2ui.ComponentHost).toBe("function")
    expect(typeof a2ui.A2uiAttrs).toBe("function")
    expect(typeof a2ui.A2uiDepthInjectors).toBe("function")
    expect(typeof a2ui.useA2uiNode).toBe("function")
    expect(typeof a2ui.useSurfaceRoot).toBe("function")
    expect(typeof a2ui.useSurfaceActions).toBe("function")
    expect(a2ui.A2UI_CONTEXT).toBeTruthy()
    expect(a2ui.A2UI_RENDERER).toBeTruthy()
    expect(a2ui.A2UI_DEPTH).toBeTruthy()
  })

  it("从 core 重导的协议工具都在", () => {
    expect(typeof a2ui.toWireMessage).toBe("function")
    expect(typeof a2ui.ariaAttributesOf).toBe("function")
    expect(typeof a2ui.accessibilityOf).toBe("function")
    expect(typeof a2ui.validationOf).toBe("function")
    expect(typeof a2ui.childNodesOf).toBe("function")
    expect(typeof a2ui.childNodeOf).toBe("function")
    expect(typeof a2ui.iconPathOf).toBe("function")
    expect(typeof a2ui.safeMediaUrl).toBe("function")
    expect(a2ui.MAX_RENDER_DEPTH).toBeGreaterThan(0)
    expect(a2ui.A2uiRenderError).toBeTruthy()
  })
})
