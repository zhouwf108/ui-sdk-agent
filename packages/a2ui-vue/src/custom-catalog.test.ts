import { cleanup, render } from "@testing-library/vue"
import { afterEach, describe, expect, it } from "vitest"
import { h, nextTick } from "vue"
import A2uiSurface from "./A2uiSurface.vue"
import {
  ComponentRegistry,
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  createA2ui,
  defineA2uiComponent,
  defineCatalog,
  uiSdkCatalog,
} from "./index"

/**
 * 自定义 catalog 在 Vue 端的接线：`defineCatalog()` 产出的 catalog 与
 * `defineA2uiComponent({ schema })` 注册的组件必须能一起工作，
 * 并且 `catalogFromRegistry()` 能把同一份 schema 还原成 catalog。
 */

afterEach(cleanup)

const CATALOG_ID = "https://example.com/catalogs/custom.json"

const markerSchema = { properties: { label: { type: "string" } }, required: ["label"] }

function customCatalog() {
  return defineCatalog({
    id: CATALOG_ID,
    components: [{ name: "CustomMarker", ...markerSchema }],
  })
}

function surfaceMessages() {
  return [
    {
      version: "1.0",
      createSurface: {
        surfaceId: "main",
        catalogId: CATALOG_ID,
        components: [{ id: "root", component: "CustomMarker", label: "hi" }],
      },
    },
  ]
}

describe("自定义 catalog 在 Vue 端接线", () => {
  it("按自定义 catalogId 渲染注册表里的自定义组件", async () => {
    const marker = defineA2uiComponent({
      name: "CustomMarker",
      component: () => h("span", { class: "custom-marker" }, "custom"),
      schema: markerSchema,
    })
    const a2ui = createA2ui({
      components: [marker],
      catalogs: [uiSdkCatalog, customCatalog().toCatalog()],
    })
    const view = render(A2uiSurface, {
      props: { surfaceId: "main" },
      global: { plugins: [a2ui] },
    })

    a2ui.process(surfaceMessages())
    await nextTick()

    expect(view.container.querySelector(".custom-marker")).toBeTruthy()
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
