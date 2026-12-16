import { describe, expect, it } from "vitest"
import { A2uiCatalogError } from "@a2ui/web_core/errors"
import { Catalog, peekValue } from "./adapter"
import type { ComponentNode } from "./adapter"
import { readNodeProps } from "./binding"
import { UI_SDK_CATALOG_ID, uiSdkCatalogJson } from "./catalog/catalog"
import { builtinFunctions, validationFunctionNames } from "./functions"
import { A2uiSurfaceStore } from "./surface"
import type { A2uiAction } from "./types"

/**
 * 上游 `@a2ui/web_core` 契约测试。
 *
 * 这些用例不是在测上游，而是把「我们假设上游是这么行为的」写成断言：
 * 上游升级（0.17 → 0.18）时，凡是假设变了就会在这里红，而不是等到用户现场。
 */

function textOf(node: ComponentNode | undefined): unknown {
  if (!node) return undefined
  return readNodeProps(peekValue(node.props)).values.text
}

function surface(components: unknown[], dataModel: Record<string, unknown> = {}) {
  const errors: { code: string; message: string }[] = []
  const store = new A2uiSurfaceStore({
    onAction: (_action: A2uiAction) => {},
    onError: (issue) => {
      errors.push(issue)
    },
  })
  store.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ])
  return { store, errors }
}

const IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u

describe("上游契约：catalog 文档", () => {
  it("发布的 catalog JSON 能被 0.18 的 fromJson 加载，且 toJson 回环仍是 18 组件 / 14 函数", () => {
    const json = uiSdkCatalogJson()
    const catalog = Catalog.fromJson(json)

    expect(catalog.components.size).toBe(18)
    expect(catalog.functions.size).toBe(14)
    expect([...catalog.components.keys()].sort()).toEqual(Object.keys(json.components as object).sort())

    const reloaded = Catalog.fromJson(catalog.toJson())
    expect([...reloaded.components.keys()].sort()).toEqual([...catalog.components.keys()].sort())
    expect([...reloaded.functions.keys()].sort()).toEqual([...catalog.functions.keys()].sort())
  })

  it("组件 properties 下的 `@` 前缀 mixin 键不再让 fromJson 抛错（0.18 修复）", () => {
    const json = uiSdkCatalogJson() as {
      components: Record<string, { properties: Record<string, unknown> }>
    }
    // 0.18 起，`Catalog.fromJson()` 接受 v1.0 扁平 catalog 里的
    // `@catalogId` / `@metadata` / `@accessibility` / `@checks` 混入键。
    json.components.Text.properties["@accessibility"] = { type: "object" }
    json.components.Text.properties["@checks"] = { type: "array" }

    const catalog = Catalog.fromJson(json)
    expect(catalog.components.size).toBe(18)
    // 混入键不能被当成普通属性混进组件实现里
    expect(catalog.components.get("Text")?.schema).toBeTruthy()
  })
})

describe("上游契约：函数名必须是 UAX #31 标识符（0.18 BREAKING）", () => {
  it("我们自己的 14 个函数名与全部参数名合法", () => {
    const json = uiSdkCatalogJson() as {
      functions: Record<string, { properties: { args: { properties: Record<string, unknown> } } }>
    }

    const functionNames = Object.keys(json.functions)
    expect(functionNames).toHaveLength(14)
    for (const name of functionNames) expect(name, `函数名 ${name}`).toMatch(IDENTIFIER)

    for (const [name, entry] of Object.entries(json.functions)) {
      const argNames = Object.keys(entry.properties.args.properties)
      for (const arg of argNames) expect(arg, `${name} 的参数名 ${arg}`).toMatch(IDENTIFIER)
    }
  })

  it("自定义函数名一旦带 `-` 或 `.`，0.18 的 fromJson 直接拒绝", () => {
    const json = uiSdkCatalogJson() as {
      functions: Record<string, { properties: Record<string, unknown> }>
    }
    const original = json.functions.required as {
      properties: { "@call": { const: string } }
    }
    const bad = JSON.parse(JSON.stringify(original)) as typeof original
    bad.properties["@call"].const = "my-fn"
    json.functions["my-fn"] = bad

    expect(() => Catalog.fromJson(json)).toThrow(A2uiCatalogError)
  })
})

describe("上游契约：ValidationResult.valid 是严格布尔（0.18 BREAKING）", () => {
  it("basic catalog 的校验函数返回严格布尔：validator 是 `{ valid: boolean }`，逻辑函数是 `boolean`", () => {
    // 0.18 起 `GenericBinder` 用 `rec.valid === true` 判定，不再 `Boolean(...)` 强转。
    // 我们不自带 validator，全部依赖这里列出的实现，所以先把它们的返回形状钉住。
    const validators: Record<string, Record<string, unknown>> = {
      required: { value: "" },
      regex: { value: "abc", pattern: "^a" },
      length: { value: "abc", min: 1 },
      numeric: { value: "12.5", min: 0 },
      email: { value: "a@b.co" },
    }
    for (const [name, args] of Object.entries(validators)) {
      const implementation = builtinFunctions.get(name)
      expect(implementation, `缺少函数 ${name}`).toBeTruthy()
      const result = implementation!.execute(args, {} as never) as { valid?: unknown }
      expect(typeof result.valid, `${name} 的 valid`).toBe("boolean")
    }

    // `and` / `or` / `not` 在 v1.0 里直接返回布尔，不裹 ValidationResult
    const logical: Record<string, Record<string, unknown>> = {
      and: { values: [{ valid: true }, { valid: true }] },
      or: { values: [{ valid: true }, { valid: false }] },
      not: { value: { valid: true } },
    }
    for (const [name, args] of Object.entries(logical)) {
      const implementation = builtinFunctions.get(name)
      expect(implementation, `缺少函数 ${name}`).toBeTruthy()
      expect(typeof implementation!.execute(args, {} as never), `${name} 的返回`) .toBe("boolean")
    }

    // validationFunctionNames 里的名字必须都能在上面两组里找到实现
    expect([...Object.keys(validators), ...Object.keys(logical)].sort()).toEqual([...validationFunctionNames].sort())
  })

  it("`@checks` 求值出的 isValid 也是布尔，组件据此决定 invalid 态", () => {
    const { store } = surface(
      [
        {
          id: "root",
          component: "TextField",
          label: "Amount",
          value: { "@path": "/amount" },
          "@checks": [
            {
              condition: { "@call": "numeric", args: { value: { "@path": "/amount" }, min: 0 } },
              message: "必须是数字",
            },
          ],
        },
      ],
      { amount: "abc" },
    )

    const invalid = readNodeProps(peekValue(store.getRoot("main")!.props))
    expect(invalid.values.isValid).toBe(false)
    expect(invalid.values.validationErrors).toEqual(["必须是数字"])

    store.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/amount", value: "12.5" } }])

    const valid = readNodeProps(peekValue(store.getRoot("main")!.props))
    expect(valid.values.isValid).toBe(true)
    expect(valid.values.validationErrors).toEqual([])
    store.dispose()
  })
})

describe("上游契约：数字字符串参与格式化（0.18 修复）", () => {
  it("`TextField(variant: number)` 写回的字符串可以直喂 formatCurrency，不再报 EXPRESSION_ERROR", () => {
    const { store, errors } = surface(
      [
        { id: "root", component: "Column", children: ["input", "total"] },
        {
          id: "input",
          component: "TextField",
          label: "Amount",
          variant: "number",
          value: { "@path": "/amount" },
        },
        {
          id: "total",
          component: "Text",
          text: { "@call": "formatCurrency", args: { value: { "@path": "/amount" }, currency: "CNY" } },
        },
      ],
      // number 输入框写进 dataModel 的是字符串，不是 number
      { amount: "12.5" },
    )

    expect(errors).toEqual([])
    const total = (readNodeProps(peekValue(store.getRoot("main")!.props)).values.children as ComponentNode[])[1]
    const text = String(textOf(total))
    expect(text).toContain("12.5")

    store.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/amount", value: "1280" } }])
    expect(errors).toEqual([])
    expect(String(textOf(total))).toContain("1,280")
    store.dispose()
  })
})
