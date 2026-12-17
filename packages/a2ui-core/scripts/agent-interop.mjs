/**
 * 演示：渲染器报出的能力声明，被官方 `@a2ui/agent` 解析成什么。
 *
 * 运行：pnpm --filter @ui-sdk-a2ui/core demo:agent-interop
 * 前置：先构建本包（dist 里有产物），`@a2ui/agent` 在 devDependencies 里。
 *
 * 这条链在测试里是断言，在这里是把中间结果打出来给人看：
 * ① 我们发给 agent 的能力声明长什么样；
 * ② agent 认不认这份声明；
 * ③ agent 解析后手上多了哪个 catalog、里面有哪些组件和函数；
 * ④ 反向：agent 按这份 catalog 生成的 payload，渲染侧收不收；未声明的组件会不会被拒。
 */
import { readRendererCapabilities, resolveCatalogs, CatalogConfig } from "@a2ui/agent"
import { A2uiSurfaceStore, Catalog, defineCatalog, uiSdkCatalog, uiSdkCatalogJson } from "../dist/index.js"

const BIZ_ID = "https://example.com/catalogs/logistics.json"

// 与 apps/a2ui-vue-demo 的 demo/biz/catalog.ts 同构（那儿带 .vue 组件，Node 里跑不了）
const biz = defineCatalog({
  id: BIZ_ID,
  title: "物流业务 catalog",
  instructions: "只能用 LogisticsBoard / ShipmentTracker 这两个组件。",
  components: [
    {
      name: "LogisticsBoard",
      properties: {
        title: { type: "string" },
        children: { $ref: "common_types.json#/$defs/ChildList" },
      },
      required: ["title"],
    },
    {
      name: "ShipmentTracker",
      properties: {
        orderNo: { $ref: "common_types.json#/$defs/DynamicString" },
        progress: { $ref: "common_types.json#/$defs/DynamicNumber" },
      },
      required: ["orderNo"],
    },
  ],
  functions: [
    {
      name: "estimateArrival",
      returnType: "string",
      args: { properties: { orderNo: { type: "string" } }, required: ["orderNo"] },
    },
  ],
})

const issues = []
const store = new A2uiSurfaceStore({
  catalogs: [uiSdkCatalog, biz.toCatalog()],
  onError: (issue) => issues.push(`${issue.code}: ${issue.message}`),
})

const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
const declaredV1 = capabilities["1.0"]

console.log("① 渲染器发给 agent 的能力声明")
console.log(
  JSON.stringify(
    {
      protocolVersions: Object.keys(capabilities),
      supportedCatalogIds: declaredV1.supportedCatalogIds,
      inlineCatalogs: declaredV1.inlineCatalogs.map((document) => ({
        catalogId: document.catalogId,
        components: Object.keys(document.components ?? {}),
        functions: Object.keys(document.functions ?? {}),
      })),
    },
    null,
    2,
  ),
)
console.log(`   内联文档体积：${JSON.stringify(declaredV1.inlineCatalogs).length} 字节\n`)

// 真实接入时这份声明躲在传输层的 metadata 里，1.0 的 key 是 `a2uiRendererCapabilities`
const fromTransport = readRendererCapabilities({ a2uiRendererCapabilities: capabilities }, "1.0")
console.log(`② agent 侧读取声明：${fromTransport ? "接受" : "拒绝"}\n`)

// agent 自己只认识 basic catalog，自定义那两份全靠内联文档带过去
const active = resolveCatalogs([new CatalogConfig(Catalog.fromJson(uiSdkCatalogJson()))], fromTransport, true)
console.log(`③ agent 侧的活动 catalog（${active.length} 个）`)
for (const catalog of active) {
  const components = [...catalog.components.keys()]
  const shown = components.length > 6 ? `${components.slice(0, 6).join("、")} …共 ${components.length} 个` : components.join("、")
  console.log(`   - ${catalog.id}`)
  console.log(`     组件：${shown}`)
  console.log(`     函数：${[...catalog.functions.keys()].join("、")}`)
}
console.log()

const bizActive = active.find((catalog) => catalog.id === BIZ_ID)
console.log("④ agent 手上这份 catalog 能生成什么（组件名在白名单里才算数）")
for (const name of ["LogisticsBoard", "ShipmentTracker", "Timeline", "CostCenterPicker"]) {
  const known = bizActive.components.has(name)
  console.log(`   ${known ? "✓" : "✗"} ${name}${known ? "" : " —— catalog 里没有，agent 不该生成"}`)
}
console.log()

console.log("⑤ 反过来：按这份 catalog 生成的 payload，渲染侧收不收")
store.process([
  {
    version: "1.0",
    createSurface: {
      surfaceId: "demo",
      catalogId: BIZ_ID,
      dataModel: { orderNo: "SF-7788-2026" },
      components: [
        { id: "root", component: "LogisticsBoard", title: "运单跟踪", children: ["tracker"] },
        { id: "tracker", component: "ShipmentTracker", orderNo: { "@path": "/orderNo" }, progress: 62 },
      ],
    },
  },
])
console.log(`   合法 payload：${store.hasSurface("demo") ? "接受（surface 已建）" : "被拒"}`)

issues.length = 0
store.process([
  {
    version: "1.0",
    createSurface: {
      surfaceId: "bad",
      catalogId: BIZ_ID,
      components: [{ id: "root", component: "Timeline" }],
    },
  },
])
console.log(`   未声明的组件：${store.hasSurface("bad") ? "接受（不该）" : "被拒（预期）"}`)
for (const issue of issues) console.log(`     ${issue}`)

store.dispose()
