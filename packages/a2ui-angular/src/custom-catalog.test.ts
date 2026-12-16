import { Component, Input } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, describe, expect, it } from "vitest"
import {
  ComponentRegistry,
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  defineA2uiComponent,
  defineCatalog,
  uiSdkCatalog,
} from "../dist/index.js"
import type { A2uiMessage, ComponentNode } from "../dist/index.js"
import { mountSurface } from "./test-utils"

/**
 * 自定义 catalog 在 Angular 端的接线。
 *
 * 从 `../dist/index.js` 导入（与 test-utils 一致）：验的是真正发布的产物，
 * 而不是源码别名。自定义组件必须是带 `node` 输入的 Angular 组件。
 *
 * 这里用 `@Input()` setter 而不是 `input.required()`：测试文件由 esbuild 直译，
 * 组件走 JIT 编译，而 JIT 只能从属性装饰器里认出输入，认不出 `input()` 信号字段，
 * 会报 NG0303 且拿不到 `node`。模板把 `node.type` 渲染出来，才能证明输入真的送达。
 */

const CATALOG_ID = "https://example.com/catalogs/custom.json"
const markerSchema = { properties: { label: { type: "string" } }, required: ["label"] }

@Component({
  selector: "a2ui-test-custom-marker",
  template: `<span class="custom-marker">{{ rendered }}</span>`,
})
class CustomMarker {
  rendered = ""

  @Input() set node(value: ComponentNode) {
    this.rendered = value.type
  }
}

afterEach(() => {
  TestBed.resetTestingModule()
})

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

describe("自定义 catalog 在 Angular 端接线", () => {
  it("按自定义 catalogId 渲染注册表里的自定义组件", () => {
    const marker = defineA2uiComponent({
      name: "CustomMarker",
      component: CustomMarker,
      schema: markerSchema,
    })
    const mounted = mountSurface([], {}, {
      components: [marker],
      catalogs: [uiSdkCatalog, customCatalog().toCatalog()],
    })

    // mountSurface 固定用 basic catalog 建了一个空 surface，这里换成自定义 catalog
    mounted.renderer.process([{ version: "1.0", deleteSurface: { surfaceId: "main" } }] as A2uiMessage[])
    mounted.renderer.process(surfaceMessages())
    mounted.flush()

    expect(mounted.fixture.nativeElement.querySelector(".custom-marker")).toBeTruthy()
    expect(mounted.fixture.nativeElement.querySelector(".custom-marker").textContent).toBe("CustomMarker")
    mounted.renderer.store.dispose()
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
