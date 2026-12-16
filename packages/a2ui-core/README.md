# @ui-sdk-a2ui/core

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

A2UI 1.0 的**框架无关核心层**：[`@ui-sdk-a2ui/vue`](https://www.npmjs.com/package/@ui-sdk-a2ui/vue)
的协议实现住在这里，React / Svelte 适配器将来共用同一份。

它做的事：解析 A2UI 消息、维护 surface 与 dataModel、求值 `Dynamic*` 绑定、跑 `@checks`、
派发 action、承载 catalog 与双向 RPC。它**不碰任何框架**，也不渲染任何 DOM ——
组件模板在适配器包里。

```bash
npm install @ui-sdk-a2ui/core
```

给 LLM / agent 用的精简 API 说明见 [`docs/llms.txt`](./docs/llms.txt)。

## 入口

| 导入 | 内容 |
| --- | --- |
| `@ui-sdk-a2ui/core` | `A2uiSurfaceStore`、`ComponentRegistry`、绑定与校验工具、`toWireMessage()`、`A2uiRenderError` |
| `@ui-sdk-a2ui/core/catalog` | `createUiSdkCatalog()`、`uiSdkCatalog`、`uiSdkCatalogJson()`、`UI_SDK_CATALOG_ID` |
| `@ui-sdk-a2ui/core/catalog.json` | basic catalog 的 JSON 文档，给 agent 侧直接加载 |

## 用法（不经过任何 UI 框架）

```ts
import { A2uiSurfaceStore, ComponentRegistry, toWireMessage } from "@ui-sdk-a2ui/core"

const store = new A2uiSurfaceStore({
  registry,
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
  onError: (issue) => console.warn(issue.code, issue.message),
})

store.process([
  { version: "1.0", createSurface: { surfaceId: "main", catalogId: "https://a2ui.org/specification/v1_0/catalog.json" } },
  { version: "1.0", updateComponents: { surfaceId: "main", components: [/* … */] } },
])

const surface = store.getSurface("main")
console.log(surface?.dataModel)
```

适配器负责把 `surface` 的变更桥到自己的响应式系统（Vue 用 `effect` + `shallowRef`）。

## 能力协商

渲染器 → agent 的方向只有这两条只读接口。协议没有入站的"请报能力"消息，握手由宿主
用自己的传输发出去：

```ts
const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
// { "1.0": { supportedCatalogIds: [...], inlineCatalogs?: [...] } }

const snapshot = store.getRendererDataModel() // 只有 sendDataModel 为真的 surface 才有
```

- `versions` 默认 `["1.0"]`：本包只实现 1.0，别的版本号不该出现在声明里。
- `includeInlineCatalogs` 把每个 catalog 的 `toJson()` 塞进声明，agent 可直接按自定义组件生成 payload。
- 运行时追加 catalog 用 `store.addCatalog(catalog)`。两条边界：已建好的 surface 仍用它创建时那批
  catalog；同一个 id 再注册会抛 `A2uiCatalogError`。要改定义就用
  `uiSdkCatalog.derive({ catalogId })` 换个 id（`derive` 不继承 instructions）。
- **catalog 里的函数名与参数名必须是 UAX #31 标识符**：`my_fn` 可以，`my-fn` / `a.b` 不行。
  `@a2ui/web_core@0.18.0` 起 `Catalog.fromJson()` 会直接拒绝后者，写自定义 catalog 时别踩。

## 自定义 catalog

18 个 basic 组件之外，业务组件用 `defineCatalog()` 声明：属性显式写成 JSON Schema，包只负责拼
协议样板（组件的 `component: { const }`、函数的 `@call` + `args` 信封），拼完交给 web_core
校验并按协议补 `$defs` 与联合类型。

```ts
import { defineCatalog } from "@ui-sdk-a2ui/core"

const hr = defineCatalog({
  id: "https://example.com/catalogs/hr.json",
  instructions: "Use CostCenterPicker for cost centers.",
  components: [
    {
      name: "CostCenterPicker",
      properties: {
        label: { type: "string" },
        value: { $ref: "common_types.json#/$defs/DynamicString" },
      },
      required: ["label"],
    },
  ],
})

store.addCatalog(hr.toCatalog()) // 渲染侧从此认这个组件
store.getRendererCapabilities({ includeInlineCatalogs: true }) // agent 侧从这里认识它
hr.toJson() // 写文件或塞进 prompt
```

四条硬规矩：

1. **不做 TS 类型 → schema 推导**。属性一律显式写 JSON Schema；`$ref` 只接受
   `common_types.json#/$defs/<name>`，本地 `#/$defs/...` 不支持（直接内联）。
2. `$ref` 由本包静态校验。原因是 web_core 对解析不到的 `$ref` **宽容**：实测写成不存在的
   def 名，`Catalog.fromJson()`、`component.schema`、`validationSchema` 乃至真渲染一遍都不报错，
   属性会静悄悄变成 any。
3. 组件名 / 函数名 / 参数名必须是 UAX #31 标识符（`my_fn`，不是 `my-fn`）。
4. 注册表与 catalog 必须一致：`catalogFromRegistry(registry, { id })` 从带 `schema` 的
   `defineA2uiComponent()` 生成 catalog（缺 schema 抛错并点名）；`assertCatalogMatchesRegistry()`
   做启动自检，两侧多一个少一个都会点名。

## 宿主渲染钩子

`Text` 的 `renderText` 与媒体的 `renderMediaFallback` **不是协议字段**：它们是宿主级开关，
agent 看不到。core 只给类型与 `mediaFallbackStateOf()`，实际渲染在各适配器里。

```ts
import type { A2uiHostHooks } from "@ui-sdk-a2ui/core"

// 每个适配器把自己的返回类型填进 TRender
type Hooks = A2uiHostHooks<unknown>
```

`state = { status: "loading" | "error", variant, description?, node }`；返回 `null` 表示这一态
不接管。渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

## 硬约束

`src/**` 不得 `import "vue"`，也不得引用 `.vue`。core 里有一条源码扫描测试守着这条线：
协议实现只写一遍，适配器只写模板。

## 双向 RPC

出站消息统一归一化为 `A2uiOutboundMessage`（`action` / `callAgentFunction` /
`rendererFunctionResponse` / `error`），宿主用 `toWireMessage()` 转成 1.0 信封发出去。
反方向用 `process()`（后台执行）或 `processAsync()`（可 await、可传 `userActivated`）。
没有出站接收方时，远程调用立刻抛 `NO_OUTBOUND`，不会空等超时。

## 版本

`0.1.0-beta.2` 对应 A2UI **1.0**。0.9 / 0.9.1 未适配。

Apache-2.0。
