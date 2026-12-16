# Changelog

## 0.1.0-beta.3

- `@a2ui/web_core` 0.17 → 0.18，本包零源码改动通过。三条 breaking 的实测判定写进
  `upstream.test.ts`：函数名与参数名必须是 UAX #31 标识符；`GenericBinder` 改严格布尔对我们
  没有影响（本包不自带 validator）；`ChoicePicker` 的宽度约束与渲染器无关
- 新增自定义 catalog 构建：`defineCatalog({ id, components, functions })` 拼装 1.0 catalog 文档
  （`toJson()`）与 `Catalog` 实例（`toCatalog()`）；`catalogFromRegistry(registry, { id })` 从
  `defineA2uiComponent({ name, component, schema })` 反推，缺 `schema` 直接点名报错；
  `assertCatalogMatchesRegistry()` 是启动自检。属性一律显式 JSON Schema，不做 TS 类型推导
- `$ref` 只接受 `common_types.json#/$defs/<name>`：web_core 对解析不到的 ref 是静默 any
  （`Catalog.fromJson()`、校验、渲染都不报错），所以在本包静态拦住，并导出 `V10_STANDARD_DEFS`
- 新增七端契约表：`componentContract` 从解析后的 basic catalog 推导（展开 `allOf` / `oneOf` /
  `$ref`）出每个组件的 `props` / `enums` / `required`；`assertComponentContract()` 让六个适配器
  各自声明自己读的属性并与表双向比对；`CONTRACT_COMMON_PROPS` 圈出由 core helper 统一处理的
  通用属性（`weight` / `child` / `children` / `align` / `justify` / `direction` / `@checks`）
- public API 只增不减

## 0.1.0-beta.2

- 新增渲染器能力协商：`store.getRendererCapabilities({ versions?, includeInlineCatalogs? })` 与
  `store.getRendererDataModel()`。协议没有入站的「请求能力」消息，握手由宿主用自己的传输发出；
  `versions` 默认 `["1.0"]`，`includeInlineCatalogs` 把各 catalog 的 `toJson()` 塞进声明
- 新增 `store.addCatalog(catalog)` 运行时追加 catalog：已建好的 surface 仍用它创建时那批；
  同一 id 再注册抛 `A2uiCatalogError`，要改定义就用 `uiSdkCatalog.derive({ catalogId })` 换个 id
  （`derive` 不继承 instructions）
- 新增 `A2uiHostHooks<TRender>` 与 `mediaFallbackStateOf()`：宿主渲染钩子的类型，以及
  `{ status, variant, description?, node }` 这份统一 payload。两个钩子不是协议字段
- `inputs` / `layout` / `tabs` 从六个适配器收进 core：`asText` / `asNumber` / `asBoolean` /
  `asStringList` / `writeBack` / `invalidOf` / `isoBound`、`weightStyle` / `stackStyle` /
  `listStyle` / `camelStyle`、`tabEntriesOf`。布局统一产出 kebab-case，由适配器转 camelCase
- public API 只增不减；`@a2ui/web_core` 仍是 0.17

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/core`（与 Vue / React / Svelte 适配器同一 scope；
agent 运行时相关的 driver 在 `@ui-sdk-agent/*`）。

- A2UI 1.0 surface 生命周期：`createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`
- `Dynamic*` 三态求值、`ChildList`（含模板与 `@index`）、`Action` 派发、`@checks` 校验、`@accessibility`
- basic catalog 的 18 个组件与 14 个函数；`createUiSdkCatalog({ functions, agentFunctions })` 派生自定义 catalog
- 双向 RPC：`callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error`，
  归一化为 `A2uiOutboundMessage`，`toWireMessage()` 还原 1.0 信封
- 错误与诊断：`A2uiRenderError` / `toA2uiIssue` / `NO_OUTBOUND`
