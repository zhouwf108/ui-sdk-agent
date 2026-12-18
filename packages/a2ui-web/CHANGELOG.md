# Changelog

## 0.1.0-beta.3

- 五个字段组件的红边与错误文字改成「写过才显示」：`@checks` 的结果先过 core 的
  `revealOf(validation, touched, value)` —— 用户没往这个字段写过值、agent 也没预填内容时，空表单
  开局不再整屏红；用户一输入就置 `touched`，之后清空照常提示（agent 预填了非空但不合法的值也照常
  提示）。`A2uiComponentContext` 新增 `touched` / `invalid` / `message`，组件只读这三个，不再自己
  把 `errors[0]` 塞进 `FieldError`
- `@checks` 失败时，数字框与日期 / 时间 / 密码框也拿到红边：底座的 `number-input-control` 没有
  `[data-invalid]` 分支（必填只红提示文字），日期 / 时间 / 密码这类「盒子包零件」的控件有红边、
  但聚焦时固定画 `outline: 4px solid var(--ui-ring)`，4px 实心灰环把 1px 红边淹掉。改用 core 的
  `invalidFieldStyle()` 补一次（红边 + 20% 红的聚焦环，颜色留 `--a2ui-invalid-border`），
  校验通过后撤掉内联样式（数字框补在内部 `<input>`，密码框补在 `ui-password-input` 盒子上）
- 排版默认值改由 core 提供：`Row` / `Column` / `List` 的间距（`--a2ui-gap`，默认 12px）、`Card`
  的内边距与描边（`--a2ui-card-*`），与其它适配器一致
- 五个字段组件的错误提示改成常驻占位槽，用 `visibility` 而不是 `hidden` 切换（`hidden` 走
  `display: none`，会把高度折叠，提示一出现字段照样跳）
- 跟随 `@ui-sdk-a2ui/core` 0.1.0-beta.3：`@a2ui/web_core` 升到 0.18，本包渲染代码无需改动
- 公开导出 `defineCatalog` / `catalogFromRegistry` / `assertCatalogMatchesRegistry`、
  `A2uiCatalog*` 类型与 `ComponentNode`：写自定义组件与自定义 catalog 不必再直接依赖 core
- 新增自定义 catalog 接线测试：按自定义 `catalogId` 渲染注册表里的自建组件，以及 `schema`
  经 `catalogFromRegistry` 还原后与注册表双向自检
- 新增 `contract.test.ts`：本包读的属性与 core 的 `componentContract` 双向比对，
  上游 basic catalog 新增属性、或本包漏接一个属性都会在测试里点名

## 0.1.0-beta.2

- 新增宿主渲染钩子（非协议）：`createA2ui({ renderText, renderMediaFallback })` 返回
  `Node | string`（本包没有框架运行时）。兜底节点按 `status + variant + description` 复用，
  状态切换时不会反复重建；自定义组件可通过 `ctx.host` 复用同一份钩子
- `Text` 在有 `renderText` 时替换 `textContent`（文本未变不重建）；三个媒体组件的根节点改成
  稳定的 `span` / `div` 包裹，内层原生元素常驻并监听 `load` / `loadedmetadata` / `error` 切状态
- 布局与 Tabs 展开改由 `@ui-sdk-a2ui/core` 提供：删除 `src/layout.ts`、`src/tabs.ts`；
  `src/inputs.ts` 保留为属性名映射
- 渲染器能力协商可用：`store.getRendererCapabilities()` / `getRendererDataModel()` /
  `addCatalog()`
- 依赖：`@ui-sdk/web` / `@ui-sdk/core` 升到 `0.1.0-beta.25`

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/web`，协议层是 `@ui-sdk-a2ui/core`（与
`@ui-sdk-a2ui/react` / `@ui-sdk-a2ui/vue` 共用）。把 A2UI 1.0 的声明式 JSON 渲染成
`@ui-sdk/web` 的自定义元素，**没有框架运行时**（只有 DOM 与自定义元素）。

- `createA2ui({ catalogs, components, registry, onAction, onOutbound, onError })` →
  `{ store, registry, process, processAsync, mount, createSurface, defineSurfaceElement }`
- `mount(surfaceId, el)` 返回真正卸载的函数：取消 surface / action 订阅、停止每个节点的
  effect、逆序执行组件清理、摘掉 DOM；`createSurface(surfaceId)` 返回可自行插入文档的
  `div[data-a2ui-surface]`（带 `destroy()`）
- `defineSurfaceElement(tag = "a2ui-surface")`：注册真实自定义元素，供纯 HTML 页面使用；
  读 `surface-id` 属性 / 渲染器可换；重复注册同一 tag 抛 `A2uiRenderError` 并说明冲突
- 18 个 basic 组件（Text / Image / Icon / Video / AudioPlayer / Row / Column / List / Card /
  Tabs / Modal / Divider / Button / TextField / CheckBox / ChoicePicker / Slider / DateTimeInput），
  属性语义、DOM 结构与 data/aria 属性与 React 版 1:1 对齐；组件在注册表里是
  `(ctx) => Element` 渲染函数，`defineA2uiComponent` 签名不变
- 每个节点只订阅一次 `node.props`，变化只更新该节点自己的 DOM；`deleteSurface` 后清空
- 表单双向：TextField / CheckBox / ChoicePicker / Slider / DateTimeInput 走上游
  `valuechange` / `checkedchange` 写回 dataModel；`@checks` 接到 `<ui-field>` 的 `invalid`
  与 `<ui-field-error>`；`obscured` 的密码框带 `data-agent-secret`
- 双向 RPC：`callAgentFunction` / `rendererFunctionResponse` / `error` 走 `onOutbound`，
  `toWireMessage()` 转 1.0 信封；`processAsync()` 等 `callRendererFunction` 跑完
- 包入口静态 import 14 个 `@ui-sdk/web/*` 副作用入口；`sideEffects` 为
  `["./dist/index.js"]`，构建为单文件 ESM，`@ui-sdk/core` / `@ui-sdk/web` /
  `@ui-sdk-a2ui/core` 全部 external
- 值转换（`inputs.ts`）、flex 布局（`layout.ts`）与 Tabs 展开（`tabs.ts`）在本包内是同源副本，
  当前每个适配器各留一份；下个功能版本再统一提到 core
