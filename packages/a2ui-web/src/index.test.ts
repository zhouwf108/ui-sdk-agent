import { describe, expect, it } from "vitest"
import * as a2ui from "./index"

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
  })

  it("每个内置组件都是 (ctx) => Element 的渲染函数", () => {
    for (const definition of a2ui.builtinComponents) {
      expect(typeof definition.component).toBe("function")
    }
  })

  it("createA2ui 提供 store / registry 与八个方法", () => {
    const renderer = a2ui.createA2ui()
    expect(renderer.registry.size).toBe(18)
    expect(renderer.store.hasSurface("none")).toBe(false)
    expect(typeof renderer.process).toBe("function")
    expect(typeof renderer.processAsync).toBe("function")
    expect(typeof renderer.mount).toBe("function")
    expect(typeof renderer.createSurface).toBe("function")
    expect(typeof renderer.defineSurfaceElement).toBe("function")
    renderer.store.dispose()
  })

  it("DOM 等价物替代 React 专属导出", () => {
    // React 版的 useA2uiNode / useSurfaceRoot / context 在这里由显式的
    // NodeRuntime / A2uiSurface / A2uiSurfaceElement 取代。
    expect(typeof a2ui.NodeRuntime).toBe("function")
    expect(typeof a2ui.A2uiSurface).toBe("function")
    expect(typeof a2ui.A2uiSurfaceElement).toBe("function")
    expect(typeof a2ui.ComponentHost).toBe("function")
    expect(typeof a2ui.defineA2uiSurfaceElement).toBe("function")
    expect("useA2uiNode" in a2ui).toBe(false)
    expect("Provider" in a2ui).toBe(false)
  })

  it("从 core 重导的协议符号都在", () => {
    expect(typeof a2ui.A2uiSurfaceStore).toBe("function")
    expect(typeof a2ui.ComponentRegistry).toBe("function")
    expect(typeof a2ui.toWireMessage).toBe("function")
    expect(typeof a2ui.validationOf).toBe("function")
    expect(typeof a2ui.ariaAttributesOf).toBe("function")
    expect(typeof a2ui.accessibilityOf).toBe("function")
    expect(typeof a2ui.childNodesOf).toBe("function")
    expect(typeof a2ui.childNodeOf).toBe("function")
    expect(typeof a2ui.collectChildNodes).toBe("function")
    expect(typeof a2ui.safeMediaUrl).toBe("function")
    expect(typeof a2ui.iconPathOf).toBe("function")
    expect(a2ui.MAX_RENDER_DEPTH).toBeGreaterThan(0)
  })
})
