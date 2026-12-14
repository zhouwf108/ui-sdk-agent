# Changelog

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/svelte`，协议层是 `@ui-sdk-a2ui/core`（与 `@ui-sdk-a2ui/react` / `@ui-sdk-a2ui/vue` 共用）。
把 A2UI 1.0 的声明式 JSON 渲染成 `@ui-sdk/svelte` 部件（Svelte 5 runes）。

- `createA2ui({ catalogs, onAction, onOutbound, onError })` → `{ store, registry, process, processAsync, mount }`
- `<A2uiProvider store registry>` + `<A2uiSurface surfaceId>`：消费 `createSurface` / `updateComponents` /
  `updateDataModel` / `deleteSurface`；上下文用 `createContext()` + `setContext`，与 React 的 `a2ui.Provider` 等价
- 18 个 basic 组件（Text / Button / TextField / CheckBox / ChoicePicker / Slider / DateTimeInput /
  Row / Column / List / Card / Tabs / Modal / Divider / Image / Icon / Video / AudioPlayer）
- 三种 `Dynamic*` 绑定、`ChildList` 模板、`@checks` 校验、`@accessibility` 无障碍属性
- 首帧同步读 dataModel（`$state` 惰性初值），SSR 不闪空壳；`$effect` 负责后续订阅
- 双向 RPC：`callAgentFunction` / `rendererFunctionResponse` / `error` 走 `onOutbound`，
  `toWireMessage()` 转 1.0 信封；`processAsync()` 等 `callRendererFunction` 跑完
- `svelte-package` 产物：`dist/index.js` / `index.d.ts` / `catalog.js` / `catalog.d.ts` + 转发的 `.svelte`；
  `@ui-sdk/core`、`@ui-sdk/svelte`、`svelte` 全部 external
- 值转换（`inputs.ts`）、flex 布局（`layout.ts`）与 Tabs 展开（`tabs.ts`）与其他适配器同源，
  当前在每个适配器里各留一份副本；下个功能版本再统一提到 core
