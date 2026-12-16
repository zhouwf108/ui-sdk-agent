import { render } from "@solidjs/web"
import { flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { A2uiSurface } from "./A2uiSurface"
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
 * 自定义 catalog 在 Solid 端的接线：`defineCatalog()` + `defineA2uiComponent({ schema })`
 * 必须能一起渲染，`catalogFromRegistry()` 能从同一份 schema 还原 catalog。
 */

const CATALOG_ID = "https://example.com/catalogs/custom.json"
const markerSchema = { properties: { label: { type: "string" } }, required: ["label"] }

let dispose: (() => void) | undefined
let host: HTMLElement | undefined

afterEach(() => {
  dispose?.()
  dispose = undefined
  host?.remove()
  host = undefined
})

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

describe("自定义 catalog 在 Solid 端接线", () => {
  it("按自定义 catalogId 渲染注册表里的自定义组件", () => {
    const marker = defineA2uiComponent({
      name: "CustomMarker",
      component: () => <span class="custom-marker">custom</span>,
      schema: markerSchema,
    })
    const a2ui = createA2ui({
      components: [marker],
      catalogs: [uiSdkCatalog, customCatalog().toCatalog()],
    })

    host = document.createElement("div")
    document.body.appendChild(host)
    const target = host
    dispose = render(
      () => (
        <a2ui.Provider>
          <A2uiSurface surfaceId="main" />
        </a2ui.Provider>
      ),
      target,
    )
    flush()

    a2ui.process(surfaceMessages())
    flush()

    expect(target.querySelector(".custom-marker")).toBeTruthy()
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
