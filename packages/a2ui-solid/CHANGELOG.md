# Changelog

## 0.1.0-beta.3

- 五个字段组件的红边与错误文字改成「写过才显示」：`@checks` 的结果先过 core 的
  `revealOf(validation, touched, value)` —— 用户没往这个字段写过值、agent 也没预填内容时，空表单
  开局不再整屏红；用户一输入就置 `touched`，之后清空照常提示（agent 预填了非空但不合法的值也照常
  提示）。节点视图新增 `touched()` / `invalid()` / `message()` 三个访问器，组件只读这三个，不再自己
  把 `errors[0]` 塞进 `FieldError`
- `@checks` 失败时，数字框与日期 / 时间 / 密码框也拿到红边：底座的 `number-input-control` 没有
  `[data-invalid]` 分支（必填只红提示文字），日期 / 时间 / 密码这类「盒子包零件」的控件有红边、
  但聚焦时固定画 `outline: 4px solid var(--ui-ring)`，4px 实心灰环把 1px 红边淹掉。改用 core 的
  `invalidFieldStyle()` 补一次（红边 + 20% 红的聚焦环，颜色留 `--a2ui-invalid-border`），
  校验通过后撤掉内联样式
- 排版默认值改由 core 提供：`Row` / `Column` / `List` 的间距（`--a2ui-gap`，默认 12px）、`Card`
  的内边距与描边（`--a2ui-card-*`），与其它适配器一致
- 五个字段组件的错误提示改成常驻占位槽，`@checks` 提示出现或消失不再让字段与整行跳动
- 跟随 `@ui-sdk-a2ui/core` 0.1.0-beta.3：`@a2ui/web_core` 升到 0.18，本包渲染代码无需改动
- 公开导出 `defineCatalog` / `catalogFromRegistry` / `assertCatalogMatchesRegistry`、
  `A2uiCatalog*` 类型与 `ComponentNode`：写自定义组件与自定义 catalog 不必再直接依赖 core
- 新增自定义 catalog 接线测试：按自定义 `catalogId` 渲染注册表里的自建组件，以及 `schema`
  经 `catalogFromRegistry` 还原后与注册表双向自检
- 新增 `contract.test.ts`：本包读的属性与 core 的 `componentContract` 双向比对，
  上游 basic catalog 新增属性、或本包漏接一个属性都会在测试里点名

## 0.1.0-beta.2

- 新增宿主渲染钩子（非协议）：`A2uiContext` 直接 `extends A2uiHostHooks<JSX.Element>`，钩子随
  `createA2ui` 的 options 进 context，Provider 侧不用再单独传。返回 `null` 表示这一态交回原生元素
- 值转换、布局与 Tabs 展开改由 `@ui-sdk-a2ui/core` 提供：删除 `src/inputs.ts`、`src/layout.ts`、
  `src/tabs.ts`
- 渲染器能力协商可用：`store.getRendererCapabilities()` / `getRendererDataModel()` /
  `addCatalog()`
- 依赖：`@ui-sdk/solid` / `@ui-sdk/core` 升到 `0.1.0-beta.25`

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/solid`，协议层是 `@ui-sdk-a2ui/core`（与 react / vue 版共用）。
把 A2UI 1.0 的声明式 JSON 渲染成 `@ui-sdk/solid` 部件，面向 Solid 2（`solid-js` + `@solidjs/web`）。

- `createA2ui({ catalogs, onAction, onOutbound, onError })` → `{ store, registry, Provider, process, processAsync, mount }`
- `<a2ui.Provider>`（Solid context）/ `<A2uiSurface surfaceId>`：消费 `createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`
- 18 个 basic 组件（Text / Image / Icon / Video / AudioPlayer / Row / Column / List / Card / Tabs /
  Modal / Divider / Button / TextField / CheckBox / ChoicePicker / Slider / DateTimeInput）
- 三种 `Dynamic*` 绑定、`ChildList` 模板、`@checks` 校验、`@accessibility` 无障碍属性
- `createA2uiNode` / `createSurfaceRoot` 取代 React 的 `useA2uiNode` / `useSurfaceRoot`：
  Preact signals 经一次 `effect` 订阅后写入 Solid signal，节点级细粒度更新
- 双向 RPC：`callAgentFunction` / `rendererFunctionResponse` / `error` 走 `onOutbound`，
  `toWireMessage()` 转 1.0 信封；`processAsync()` 等 `callRendererFunction` 跑完
- ESM 产物（`dist/index.js`、`dist/catalog.js` + `.d.ts`），
  `solid-js` / `@solidjs/web` / `@ui-sdk/core` / `@ui-sdk/solid` / `@ui-sdk-a2ui/core` 全部 external
- 值转换（`inputs.ts`）、flex 布局（`layout.ts`）与 Tabs 展开（`tabs.ts`）与 react / vue 版同源，
  当前在每个适配器里各留一份副本；下个功能版本再统一提到 core
