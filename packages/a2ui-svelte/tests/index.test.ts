import { describe, expect, it } from "vitest"
import * as a2ui from "../src/index"

describe("公开入口", () => {
  it("导出渲染器、catalog 与组件注册表", () => {
    expect(typeof a2ui.createA2ui).toBe("function")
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
    expect(a2ui.builtinComponents).toHaveLength(18)
  })

  it("createA2ui 提供三个投递方法与可注入的上下文", () => {
    const renderer = a2ui.createA2ui()
    expect(typeof renderer.process).toBe("function")
    expect(typeof renderer.processAsync).toBe("function")
    expect(typeof renderer.mount).toBe("function")
    expect(typeof renderer.store.getRoot).toBe("function")
    expect(renderer.registry.size).toBe(18)
    // Svelte 版的框架入口是组件 + context，不是 React 的 Provider 闭包。
    expect(typeof a2ui.A2uiProvider).toBe("function")
    expect(typeof a2ui.getA2uiContext).toBe("function")
    expect(typeof a2ui.useA2uiNode).toBe("function")
    expect(typeof a2ui.useSurfaceRoot).toBe("function")
    renderer.store.dispose()
  })

  it("自定义组件可以注册进注册表", () => {
    const Custom = a2ui.A2uiText
    const definition = a2ui.defineA2uiComponent({ name: "Custom", component: Custom })
    const renderer = a2ui.createA2ui({ components: [definition] })
    expect(renderer.registry.has("Custom")).toBe(true)
    expect(renderer.registry.size).toBe(19)
    renderer.store.dispose()
  })
})
