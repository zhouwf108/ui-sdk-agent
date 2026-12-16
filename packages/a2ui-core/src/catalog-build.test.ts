import { describe, expect, it } from "vitest"
import { Catalog, peekValue } from "./adapter"
import type { ComponentNode } from "./adapter"
import { readNodeProps } from "./binding"
import {
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  defineCatalog,
} from "./catalog-build"
import { uiSdkCatalog, uiSdkCatalogJson } from "./catalog/catalog"
import { ComponentRegistry, defineA2uiComponent } from "./registry"
import { A2uiSurfaceStore } from "./surface"

const HR_CATALOG_ID = "https://example.com/catalogs/hr.json"

/** 一份典型的业务扩展 catalog：两个组件 + 一个函数。 */
function hrCatalog() {
  return defineCatalog({
    id: HR_CATALOG_ID,
    title: "HR catalog",
    instructions: "Use CostCenterPicker for cost centers.",
    components: [
      {
        name: "Section",
        description: "带标题的分组",
        properties: {
          title: { type: "string" },
          child: { $ref: "common_types.json#/$defs/Child" },
        },
        required: ["title"],
      },
      {
        name: "CostCenterPicker",
        description: "业务系统的成本中心选择器",
        properties: {
          label: { type: "string" },
          value: { $ref: "common_types.json#/$defs/DynamicString" },
          disabled: { type: "boolean", default: false },
        },
        required: ["label"],
      },
    ],
    functions: [
      {
        name: "formatCostCenter",
        description: "把成本中心代码格式化成展示文本",
        returnType: "string",
        args: { properties: { code: { type: "string" } }, required: ["code"] },
      },
    ],
  })
}

describe("defineCatalog", () => {
  it("产出的文档与内置 catalog 同构", () => {
    const json = hrCatalog().toJson()
    const builtin = uiSdkCatalogJson()

    expect(json.$schema).toBe("https://json-schema.org/draft/2020-12/schema")
    expect(json.$id).toBe(HR_CATALOG_ID)
    expect(json.catalogId).toBe(HR_CATALOG_ID)
    expect(json.protocolVersion).toBe("1.0")
    // 顶层键必须是内置文档出现过的那几个，不能自创
    expect(Object.keys(json).filter((key) => !(key in builtin))).toEqual([])

    const picker = (json.components as Record<string, any>).CostCenterPicker
    expect(picker.type).toBe("object")
    expect(picker.properties.component).toEqual({ const: "CostCenterPicker" })
    expect(picker.required).toEqual(["component", "label"])
    expect(picker.properties.value).toEqual({ $ref: "common_types.json#/$defs/DynamicString" })

    const fn = (json.functions as Record<string, any>).formatCostCenter
    expect(fn.returnType).toBe("string")
    expect(fn.properties["@call"]).toEqual({ const: "formatCostCenter" })
    expect(fn.properties.args).toEqual({
      type: "object",
      properties: { code: { type: "string" } },
      required: ["code"],
      unevaluatedProperties: false,
    })
    expect(fn.required).toEqual(["@call", "args"])
  })

  it("同一份文档能回环成 Catalog，组件数与声明一致", () => {
    const defined = hrCatalog()
    const reloaded = Catalog.fromJson(defined.toJson())

    expect(reloaded.components.size).toBe(2)
    expect(reloaded.functions.size).toBe(1)
    expect([...reloaded.components.keys()].sort()).toEqual(["CostCenterPicker", "Section"])
    expect(defined.toCatalog().components.size).toBe(2)
    // toCatalog() 每次返回同一个实例，宿主可以放心拿它去比较
    expect(defined.toCatalog()).toBe(defined.toCatalog())
  })

  it("拼错 schema 会在定义期就炸，而不是等渲染现场", () => {
    expect(() =>
      defineCatalog({
        id: HR_CATALOG_ID,
        components: [
          {
            name: "Broken",
            properties: { child: { $ref: "common_types.json#/$defs/NoSuchDef" } },
          },
        ],
      }),
    ).toThrow()
  })

  it("拒绝不合法或重名的声明", () => {
    expect(() => defineCatalog({ id: "", components: [{ name: "A" }] })).toThrow(/id/)
    expect(() => defineCatalog({ id: HR_CATALOG_ID, components: [] })).toThrow(/组件/)

    // UAX #31：组件名不能用 `-`
    expect(() => defineCatalog({ id: HR_CATALOG_ID, components: [{ name: "Cost-Center" }] })).toThrow(/UAX #31/)
    // 函数名同理
    expect(() =>
      defineCatalog({
        id: HR_CATALOG_ID,
        components: [{ name: "A" }],
        functions: [{ name: "format.a" }],
      }),
    ).toThrow(/UAX #31/)

    expect(() =>
      defineCatalog({ id: HR_CATALOG_ID, components: [{ name: "A" }, { name: "A" }] }),
    ).toThrow(/重复/)

    // `component` 键由 defineCatalog 注入，不要手写
    expect(() =>
      defineCatalog({
        id: HR_CATALOG_ID,
        components: [{ name: "A", properties: { component: { const: "B" } } }],
      }),
    ).toThrow(/component/)
  })
})

describe("自定义 catalog 的端到端渲染", () => {
  it("createSurface 能按自定义 catalogId 解析自定义组件与动态绑定", () => {
    const catalog = hrCatalog()
    const errors: unknown[] = []
    const store = new A2uiSurfaceStore({
      catalogs: [uiSdkCatalog, catalog.toCatalog()],
      onError: (issue) => errors.push(issue),
    })

    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: HR_CATALOG_ID,
          dataModel: { cc: "FIN-01" },
          components: [
            { id: "root", component: "Section", title: "成本中心", child: "picker" },
            { id: "picker", component: "CostCenterPicker", label: "成本中心", value: { "@path": "/cc" } },
          ],
        },
      },
    ])

    expect(errors).toEqual([])
    const root = store.getRoot("main")
    expect(root?.type).toBe("Section")

    const picker = readNodeProps(peekValue(root!.props)).values.child as ComponentNode
    expect(picker.type).toBe("CostCenterPicker")
    const pickerProps = readNodeProps(peekValue(picker.props)).values
    expect(pickerProps.label).toBe("成本中心")
    // `$ref: common_types.json#/$defs/DynamicString` 被解析成真实值
    expect(pickerProps.value).toBe("FIN-01")

    store.dispose()
  })

  it("注册进 store 后，能力声明里既有 catalogId 也有内联文档", () => {
    const catalog = hrCatalog()
    const store = new A2uiSurfaceStore({ catalogs: [uiSdkCatalog, catalog.toCatalog()] })

    const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
    expect(capabilities["1.0"].supportedCatalogIds).toContain(HR_CATALOG_ID)

    const inline = (capabilities["1.0"].inlineCatalogs ?? []) as {
      catalogId?: string
      components?: Record<string, unknown>
    }[]
    const hr = inline.find((entry) => entry.catalogId === HR_CATALOG_ID)
    expect(hr).toBeTruthy()
    expect(Object.keys(hr!.components ?? {})).toContain("CostCenterPicker")

    store.dispose()
  })
})

describe("catalogFromRegistry", () => {
  it("把带 schema 的组件收成 catalog，缺 schema 的组件会被点名", () => {
    const withSchema = new ComponentRegistry([
      defineA2uiComponent({
        name: "CostCenterPicker",
        component: {},
        schema: {
          description: "成本中心选择器",
          properties: { label: { type: "string" } },
          required: ["label"],
        },
      }),
    ])

    const catalog = catalogFromRegistry(withSchema, { id: HR_CATALOG_ID })
    expect([...catalog.toCatalog().components.keys()]).toEqual(["CostCenterPicker"])
    expect(
      (catalog.toJson().components as Record<string, any>).CostCenterPicker.required,
    ).toEqual(["component", "label"])

    const missing = new ComponentRegistry([
      defineA2uiComponent({ name: "NoSchema", component: {} }),
      defineA2uiComponent({ name: "CostCenterPicker", component: {}, schema: {} }),
    ])
    expect(() => catalogFromRegistry(missing, { id: HR_CATALOG_ID })).toThrow(/NoSchema/)
  })

  it("与注册表比对：双向漂移都会点名", () => {
    const catalog = catalogFromRegistry(
      new ComponentRegistry([
        defineA2uiComponent({ name: "CostCenterPicker", component: {}, schema: {} }),
        defineA2uiComponent({ name: "Section", component: {}, schema: {} }),
      ]),
      { id: HR_CATALOG_ID },
    )

    const matching = new ComponentRegistry([
      defineA2uiComponent({ name: "Section", component: {} }),
      defineA2uiComponent({ name: "CostCenterPicker", component: {} }),
    ])
    expect(() => assertCatalogMatchesRegistry(catalog, matching)).not.toThrow()

    const missingInRegistry = new ComponentRegistry([
      defineA2uiComponent({ name: "Section", component: {} }),
    ])
    expect(() => assertCatalogMatchesRegistry(catalog, missingInRegistry)).toThrow(/CostCenterPicker/)

    const extraInRegistry = new ComponentRegistry([
      defineA2uiComponent({ name: "Section", component: {} }),
      defineA2uiComponent({ name: "CostCenterPicker", component: {} }),
      defineA2uiComponent({ name: "Banner", component: {} }),
    ])
    expect(() => assertCatalogMatchesRegistry(catalog, extraInRegistry)).toThrow(/Banner/)

    // 也能直接拿 Catalog 实例比对（宿主手里通常只有它）
    expect(() =>
      assertCatalogMatchesRegistry(catalog.toCatalog(), extraInRegistry),
    ).toThrow(/Banner/)
  })
})
