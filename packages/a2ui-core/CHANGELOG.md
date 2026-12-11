# Changelog

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/core`（与 Vue / React / Svelte 适配器同一 scope；
agent 运行时相关的 driver 在 `@ui-sdk-agent/*`）。

- A2UI 1.0 surface 生命周期：`createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`
- `Dynamic*` 三态求值、`ChildList`（含模板与 `@index`）、`Action` 派发、`@checks` 校验、`@accessibility`
- basic catalog 的 18 个组件与 14 个函数；`createUiSdkCatalog({ functions, agentFunctions })` 派生自定义 catalog
- 双向 RPC：`callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error`，
  归一化为 `A2uiOutboundMessage`，`toWireMessage()` 还原 1.0 信封
- 错误与诊断：`A2uiRenderError` / `toA2uiIssue` / `NO_OUTBOUND`
