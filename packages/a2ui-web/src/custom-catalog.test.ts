import { afterEach, describe, expect, it } from "vitest"
import {
  ComponentRegistry,
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  createA2ui,
  defineA2uiComponent,
  defineCatalog,
  uiSdkCatalog,
  type A2uiMessage,
} from "./index"
import type { A2uiComponentContext } from "./types"

/**
 * 自定义 catalog 在 Web Components 端的接线：`defineCatalog()` + `defineA2uiComponent({ schema })`
 * 必须能一起渲染，`catalogFromRegistry()` 能从同一份 schema 还原 catalog。
 */

afterEach(() => {
  document.body.replaceChildren()
})

const CATALOG_ID = "https://example.com/catalogs/custom.json"
const markerSchema = { properties: { label: { type: "string" } }, required: ["label"] }

function customCatalog() {
  return defineCatalog({
    id: CATALOG_ID,
    components: [{ name: "CustomMarker", ...markerSchema }],
  })
}

function surfaceMessages(): A2uiMessage[] {
  return [
    {
      version: "1.0",
      createSurface: {
        surfaceId: "main",
        catalogId: CATALOG_ID,
        components: [{ id: "root", component: "CustomMarker", label: "hi" }],
      },
    },
  ] as A2uiMessage[]
}

describe("自定义 catalog 在 Web Components 端接线", () => {
  it("按自定义 catalogId 渲染注册表里的自定义组件", () => {
    const marker = defineA2uiComponent({
      name: "CustomMarker",
      component: (_ctx: A2uiComponentContext) => {
        const element = document.createElement("span")
        element.className = "custom-marker"
        element.textContent = "custom"
        return element
      },
      schema: markerSchema,
    })

    const a2ui = createA2ui({
      components: [marker],
      catalogs: [uiSdkCatalog, customCatalog().toCatalog()],
    })
    const target = document.createElement("div")
    document.body.appendChild(target)
    const unmount = a2ui.mount("main", target)

    a2ui.process(surfaceMessages())

    expect(target.querySelector(".custom-marker")).toBeTruthy()
    unmount()
    a2ui.store.dispose()
  })

  it("schema 能从注册表还原成 catalog，双向自检通过", () => {
    const registry = new ComponentRegistry([
      defineA2uiComponent({ name: "CustomMarker", component: {}, schema: markerSchema }),
    ])
    const generated = catalogFromRegistry(registry, { id: CATALOG_ID })

    expect(Object.keys(generated.toJson().components as object)).toEqual(["CustomMarker"])
    expect(() => assertCatalogMatchesRegistry(generated, registry)).not.toThrow()
  })
})
