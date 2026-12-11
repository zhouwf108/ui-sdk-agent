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
})
