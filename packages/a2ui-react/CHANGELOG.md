# Changelog

## 0.1.0-beta.2

- 新增宿主渲染钩子（非协议）：`createA2ui({ renderText, renderMediaFallback })`，返回 `ReactNode`。
  `Text` 可以交给宿主渲染（典型是 Markdown），三个媒体组件的加载中与失败态可以替换；
  原生元素保留在树里只 `hidden`
- 值转换、Tabs 展开与布局改由 `@ui-sdk-a2ui/core` 提供：删除 `src/inputs.ts`、`src/tabs.ts`，
  `src/layout.ts` 只剩 kebab-case → camelCase 的转接
- 渲染器能力协商可用：`store.getRendererCapabilities()` / `getRendererDataModel()` /
  `addCatalog()`
- 依赖：`@ui-sdk/react` / `@ui-sdk/core` 升到 `0.1.0-beta.25`

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/react`，协议层是 `@ui-sdk-a2ui/core`（与 `@ui-sdk-a2ui/vue` 共用）。
把 A2UI 1.0 的声明式 JSON 渲染成 `@ui-sdk/react` 部件。

- `createA2ui({ catalogs, onAction, onOutbound, onError })` → `{ store, registry, Provider, process, processAsync, mount }`
- `<a2ui.Provider>` / `<A2uiSurface surfaceId>`：消费 `createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`
- 18 个 basic 组件（Text / Button / TextField / CheckBox / ChoicePicker / Slider / DateTimeInput /
  Row / Column / List / Card / Tabs / Modal / Divider / Image / Icon / Video / AudioPlayer）
- 三种 `Dynamic*` 绑定、`ChildList` 模板、`@checks` 校验、`@accessibility` 无障碍属性
- 首帧同步读 dataModel，`renderToString` 直接带内容（SSR 不闪空壳）
- 双向 RPC：`callAgentFunction` / `rendererFunctionResponse` / `error` 走 `onOutbound`，
  `toWireMessage()` 转 1.0 信封；`processAsync()` 等 `callRendererFunction` 跑完
- 值转换（`inputs.ts`）、flex 布局（`layout.ts`）与 Tabs 展开（`tabs.ts`）与 Vue 版同源，
  当前在每个适配器里各留一份副本；下个功能版本再统一提到 core
