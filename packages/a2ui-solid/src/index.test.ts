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

  it("createA2ui 提供 Provider 与三个投递方法", () => {
    const renderer = a2ui.createA2ui()
    expect(typeof renderer.Provider).toBe("function")
    expect(typeof renderer.process).toBe("function")
    expect(typeof renderer.processAsync).toBe("function")
    expect(typeof renderer.mount).toBe("function")
    expect(renderer.registry.size).toBe(18)
    renderer.store.dispose()
  })

  it("Solid 惯用入口：createA2uiNode / createSurfaceRoot 取代 React hooks", () => {
    expect(typeof a2ui.createA2uiNode).toBe("function")
    expect(typeof a2ui.createSurfaceRoot).toBe("function")
    // React 专属的 hooks 不应出现在 Solid 包里
    expect("useA2uiNode" in a2ui).toBe(false)
    expect("useSurfaceRoot" in a2ui).toBe(false)
  })
})
