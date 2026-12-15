# Changelog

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
