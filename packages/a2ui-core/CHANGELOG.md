# Changelog

## 0.1.0-beta.3

- 新增最小几何默认值 `STACK_GAP` / `cardStyle()` / `errorSlotStyle()`：A2UI 1.0 的 `Row` /
  `Column` / `List` 没有 `gap`，`Card` 没有内边距与描边，模型无论怎么写都表达不出来，渲染方不给
  就全部紧贴。默认 12px 间距 / 16px 卡片内边距 / 一行正文高的错误槽，全部挂在 `--a2ui-*` 变量后
  面，宿主写一行就能接管或关掉（`--a2ui-gap: 0`）。六个适配器共用同一份，换框架不换间距。
  `cardStyle()` 把描边拆成 `border-width` / `-style` / `-color` 三条长写：`border` 简写里带
  `var()` 时，部分 CSSOM 实现会把整条声明丢掉
- 间距按容器分档：新增 `stackGap(kind)`，`Row` / `Column` / `List` 各走
  `--a2ui-row-gap` / `--a2ui-column-gap` / `--a2ui-list-gap`，未设时回退 `--a2ui-gap`，再回退
  4px 栅格 × 3。一块界面里并排字段要紧凑、纵向字段组要松、列表项又走另一种节奏，一个
  `--a2ui-gap` 只能三选一；形状与官方 Lit 参考实现一致（它也是按容器分变量的）。默认值不变，
  仍是 12px
- 新增 `deferTopology` 与 `store.checkTopology(surfaceIds?)`，接流式 agent 用。`updateComponents`
  随模型吐字逐帧变长时，中间态必然引用还没生成的子组件、也会把旧组件留在原处；逐帧按整树严格
  校验会把中间帧整帧丢弃。打开后投递阶段按官方 `@a2ui/agent` 的 `IN_PROGRESS_VALIDATION` 应用
  （未知组件仍拒绝），块闭合时再按整树严格复检。孤儿只查"自上次检查以来新增或替换"的组件 ——
  协议没有删除单个组件的消息，父节点重写留下的旧组件不算错。`createSurface` 不受影响，仍然严格
- 修掉同一条错误被报两遍：组级 `onError` 已经转发每个 surface 的 `onError`，surface 那条重复订阅
  已删除。流式界面上这一条会放大成几十条重复红字
- 丢掉缺 `value` 的 `updateDataModel` 半成品帧：解析器在值还没写完时会先发一帧只有
  `surfaceId` 的消息，而协议里 `value` 必填。照 web_core 的语义（无 `path` = 整份数据模型）
  会把根设成 `undefined`，表单被清空、`@checks` 里的 `required` / `regex` 随后报
  `EXPRESSION_ERROR`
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
