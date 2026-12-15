/**
 * 渲染器能力协商（renderer → agent 方向）。
 *
 * 协议里没有入站的"请报能力"消息，所以这些是宿主主动调用的只读方法；
 * 它们把 web_core 的能力落成我们自己的 API，并守住两条边界：
 * 版本线值是 `"1.0"`（不带 `v`），以及运行时注册的 catalog 必须出现在声明里。
 */
import { describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID, uiSdkCatalog } from "./catalog/catalog"
import { A2uiSurfaceStore } from "./surface"

function storeWithSurface(sendDataModel: boolean) {
  const store = new A2uiSurfaceStore()
  store.process([
    {
      version: "1.0",
      createSurface: {
        surfaceId: "main",
        catalogId: UI_SDK_CATALOG_ID,
        sendDataModel,
        dataModel: { name: "Ada" },
        components: [{ id: "root", component: "Text", text: "hi" }],
      },
    },
  ])
  return store
}

describe("getRendererCapabilities", () => {
  it("默认只报 1.0，并带上内置 catalog", () => {
    const store = new A2uiSurfaceStore()
    const capabilities = store.getRendererCapabilities()

    expect(Object.keys(capabilities)).toEqual(["1.0"])
    expect(capabilities["1.0"].supportedCatalogIds).toContain(UI_SDK_CATALOG_ID)
    store.dispose()
  })

  it("includeInlineCatalogs 内联 catalog 文档，协议版本是 1.0", () => {
    const store = new A2uiSurfaceStore()
    const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
    const inline = capabilities["1.0"].inlineCatalogs

    expect(inline).toHaveLength(1)
    expect(inline[0].catalogId).toBe(UI_SDK_CATALOG_ID)
    expect(inline[0].protocolVersion).toBe("1.0")
    store.dispose()
  })

  it("运行时 addCatalog 后出现在声明里，同 id 再注册会抛错", () => {
    const store = new A2uiSurfaceStore()
    const derived = uiSdkCatalog.derive({ catalogId: "https://example.com/catalogs/demo.json" })

    store.addCatalog(derived)
    expect(store.getRendererCapabilities()["1.0"].supportedCatalogIds).toContain(derived.id)
    expect(store.catalogs.map((catalog) => catalog.id)).toContain(derived.id)
    expect(() => store.addCatalog(derived)).toThrow()

    store.dispose()
  })
})

describe("getRendererDataModel", () => {
  it("sendDataModel 为真时给出数据模型快照", () => {
    const store = storeWithSurface(true)
    expect(store.getRendererDataModel("1.0")).toEqual({
      version: "1.0",
      surfaces: { main: { name: "Ada" } },
    })
    store.dispose()
  })

  it("没有 sendDataModel 的 surface 不上报", () => {
    const store = storeWithSurface(false)
    expect(store.getRendererDataModel()).toBeUndefined()
    store.dispose()
  })
})

describe("内置 catalog", () => {
  it("沿用 basic catalog 的 id，组件数与 1.0 参考实现一致", () => {
    expect(uiSdkCatalog.id).toBe(UI_SDK_CATALOG_ID)
    expect(uiSdkCatalog.components.size).toBe(18)
  })
})
