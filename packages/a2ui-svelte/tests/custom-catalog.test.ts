import { render } from "@testing-library/svelte"
import { flushSync, tick } from "svelte"
import { afterEach, describe, expect, it } from "vitest"
import A2uiStandalone from "../src/A2uiStandalone.svelte"
import { createA2ui } from "../src/install"
import {
  ComponentRegistry,
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  defineA2uiComponent,
  defineCatalog,
  uiSdkCatalog,
} from "../src/index"
import CustomMarker from "./CustomMarker.svelte"

/**
 * 自定义 catalog 在 Svelte 端的接线：`defineCatalog()` + `defineA2uiComponent({ schema })`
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

describe("自定义 catalog 在 Svelte 端接线", () => {
  it("按自定义 catalogId 渲染注册表里的自定义组件", async () => {
    const marker = defineA2uiComponent({
      name: "CustomMarker",
      component: CustomMarker,
      schema: markerSchema,
    })
    const a2ui = createA2ui({
      components: [marker],
      catalogs: [uiSdkCatalog, customCatalog().toCatalog()],
    })
    const view = render(A2uiStandalone, {
      props: { store: a2ui.store, registry: a2ui.registry, surfaceId: "main" },
    })

    // 先让 `$effect` 挂上订阅，再投消息
    await tick()
    await (async () => {
      flushSync(() => a2ui.process(surfaceMessages()))
      await tick()
    })()

    const rendered = view.container.querySelector(".custom-marker")
    expect(rendered).toBeTruthy()
    expect(rendered?.getAttribute("data-type")).toBe("CustomMarker")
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
