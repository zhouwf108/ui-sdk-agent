import { describe, expect, it } from "vitest"
import { CatalogConfig, readRendererCapabilities, resolveCatalogs } from "@a2ui/agent"
import { Catalog } from "./adapter"
import { defineCatalog } from "./catalog-build"
import { uiSdkCatalog, uiSdkCatalogJson } from "./catalog/catalog"
import { A2uiSurfaceStore } from "./surface"

/**
 * 跨仓互通测试：渲染器报出的能力声明，必须能被官方 `@a2ui/agent` 原样消费。
 *
 * 这条链是我们这边最容易"自说自话"的地方——`getRendererCapabilities()` 返回什么形状、
 * 用哪个 key、内联 catalog 长什么样，全都会在真实接入时被 agent 侧重新解析一遍。
 * 所以这里不用自己的断言去猜，直接调 agent 的 `readRendererCapabilities` + `resolveCatalogs`。
 */

const HR_CATALOG_ID = "https://example.com/catalogs/hr.json"

function hrCatalog() {
  return defineCatalog({
    id: HR_CATALOG_ID,
    instructions: "Use CostCenterPicker for cost centers.",
    components: [
      {
        name: "Section",
        properties: { title: { type: "string" }, child: { $ref: "common_types.json#/$defs/Child" } },
        required: ["title"],
      },
      {
        name: "CostCenterPicker",
        properties: {
          label: { type: "string" },
          value: { $ref: "common_types.json#/$defs/DynamicString" },
        },
        required: ["label"],
      },
    ],
    functions: [
      { name: "formatCostCenter", returnType: "string", args: { properties: { code: { type: "string" } } } },
    ],
  })
}

describe("@a2ui/agent 互通", () => {
  it("能力声明被 agent 原样接受，自定义 catalog 成为活动 catalog", () => {
    const hr = hrCatalog()
    const store = new A2uiSurfaceStore({ catalogs: [uiSdkCatalog, hr.toCatalog()] })

    const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
    // 1.0 的能力声明放在传输 metadata 的 `a2uiRendererCapabilities` 下
    const fromTransport = readRendererCapabilities({ a2uiRendererCapabilities: capabilities }, "1.0")
    expect(fromTransport).toBeTruthy()

    // agent 侧自己注册的 catalog 只有 basic 这一份，自定义的靠内联文档带过去
    const active = resolveCatalogs(
      [new CatalogConfig(Catalog.fromJson(uiSdkCatalogJson()))],
      fromTransport,
      true,
    )

    expect(active.map((catalog) => catalog.id)).toContain(HR_CATALOG_ID)
    const hrActive = active.find((catalog) => catalog.id === HR_CATALOG_ID)
    expect([...hrActive!.components.keys()].sort()).toEqual(["CostCenterPicker", "Section"])
    expect([...hrActive!.functions.keys()]).toEqual(["formatCostCenter"])

    store.dispose()
  })

  it("内联文档里的本地 $ref 必须可解析——agent 会强制检查，这里替我们兜住", () => {
    const hr = hrCatalog()
    const store = new A2uiSurfaceStore({ catalogs: [uiSdkCatalog, hr.toCatalog()] })
    const inline = store.getRendererCapabilities({ includeInlineCatalogs: true })["1.0"].inlineCatalogs ?? []

    // 我们自己产出的内联文档不含无法解析的本地 ref
    for (const document of inline) {
      const serialized = JSON.stringify(document)
      expect(serialized).not.toContain('"#/$defs/NoSuchDef"')
    }

    // 反向验证 agent 的检查确实生效：手工塞一份坏文档，resolveCatalogs 必须抛
    const broken = {
      "1.0": {
        supportedCatalogIds: [HR_CATALOG_ID],
        inlineCatalogs: [
          {
            catalogId: HR_CATALOG_ID,
            protocolVersion: "1.0",
            components: {
              Broken: {
                type: "object",
                properties: { component: { const: "Broken" }, child: { $ref: "#/$defs/Missing" } },
                required: ["component"],
              },
            },
          },
        ],
      },
    }
    expect(() =>
      resolveCatalogs([new CatalogConfig(Catalog.fromJson(uiSdkCatalogJson()))], broken, true),
    ).toThrow(/Missing|unresolvable/i)

    store.dispose()
  })
})
