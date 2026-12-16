/**
 * @ui-sdk-a2ui/solid
 *
 * 把 agent 生成的 A2UI 1.0 声明式 JSON 渲染成 `@ui-sdk/solid` 部件。
 *
 * 只做渲染：生成交给 `@a2ui/agent`，组件交给 `@ui-sdk/solid`，传输交给宿主。
 * 渲染出来的每个控件都是 ui-sdk 部件，因此会自动出现在 `createAgent().snapshot()` 里 ——
 * 同一个界面既能被 agent 生成，也能被 agent 操作。
 *
 * 与 `@ui-sdk-a2ui/vue` / `@ui-sdk-a2ui/react` 共用 `@ui-sdk-a2ui/core` 的协议层与
 * 18 个 basic 组件语义，差异只在响应式桥接（Preact signals → Solid signal）与部件调用方式。
 */
export { createA2ui, A2uiSurface, ComponentHost } from "./install"
export type { A2uiRenderer, CreateA2uiOptions } from "./install"
export type { A2uiSurfaceProps } from "./A2uiSurface"

export { defineA2uiComponent, ComponentRegistry } from "@ui-sdk-a2ui/core"
export {
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  defineCatalog,
} from "@ui-sdk-a2ui/core"
export type {
  A2uiCatalogComponentSpec,
  A2uiCatalogFunctionSpec,
  A2uiCatalogSpec,
  A2uiDefinedCatalog,
} from "@ui-sdk-a2ui/core"
/** 自定义组件实现拿到的节点类型，写自定义组件时不必再绕到 `@ui-sdk-a2ui/core`。 */
export type { ComponentNode } from "@ui-sdk-a2ui/core"
export { A2uiSurfaceStore } from "@ui-sdk-a2ui/core"
export type { A2uiProcessOptions, A2uiSurfaceStoreOptions } from "@ui-sdk-a2ui/core"

export { toWireMessage } from "@ui-sdk-a2ui/core"
export type {
  A2uiAgentFunctionCall,
  A2uiFunctionCall,
  A2uiOutboundAction,
  A2uiOutboundError,
  A2uiOutboundMessage,
  A2uiRendererFunctionResponse,
} from "@ui-sdk-a2ui/core"

export {
  UI_SDK_CATALOG_ID,
  createUiSdkCatalog,
  uiSdkCatalog,
  uiSdkCatalogJson,
} from "@ui-sdk-a2ui/core"
export type { CreateUiSdkCatalogOptions } from "@ui-sdk-a2ui/core"

export { builtinFunctionNames, builtinFunctions, hasBuiltinFunction } from "@ui-sdk-a2ui/core"
export { A2uiRenderError, toA2uiIssue } from "@ui-sdk-a2ui/core"
export type { A2uiIssue, A2uiIssueCode } from "@ui-sdk-a2ui/core"
export { MAX_RENDER_DEPTH, childNodesOf, childNodeOf, collectChildNodes } from "@ui-sdk-a2ui/core"
export { accessibilityOf, ariaAttributesOf, validationOf } from "@ui-sdk-a2ui/core"
export type { ValidationView } from "@ui-sdk-a2ui/core"

// React 版这里是 `useA2uiNode` / `useSurfaceRoot`；Solid 里等价物是「创建即订阅」的
// 工厂函数，名字带上 `create` 前缀，避免被误认成一次性读取。
export { createA2uiNode, createSurfaceRoot } from "./reactive"
export type { A2uiNodeView } from "./reactive"
export { A2uiContextValue, useA2uiContext, useA2uiDepth } from "./context"
export type { A2uiContext } from "./context"
export type { A2uiNodeProps } from "./types"

export {
  A2uiAudioPlayer,
  A2uiButton,
  A2uiCard,
  A2uiCheckBox,
  A2uiChoicePicker,
  A2uiColumn,
  A2uiDateTimeInput,
  A2uiDivider,
  A2uiIcon,
  A2uiImage,
  A2uiList,
  A2uiModal,
  A2uiRow,
  A2uiSlider,
  A2uiTabs,
  A2uiText,
  A2uiTextField,
  A2uiVideo,
  builtinComponents,
} from "./components/index"
export { ICON_NAMES, ICON_PATHS, iconPathOf, isIconName } from "@ui-sdk-a2ui/core"
export type { IconName } from "@ui-sdk-a2ui/core"
export { isSafeMediaUrl, safeMediaUrl } from "@ui-sdk-a2ui/core"

export type {
  A2uiAccessibility,
  A2uiAction,
  A2uiChildRef,
  A2uiComponentDefinition,
  A2uiMessage,
  A2uiProps,
  A2uiPropValue,
  A2uiValidationResult,
  A2uiValidationSeverity,
  ResolvedNodeProps,
  Unsubscribe,
} from "@ui-sdk-a2ui/core"
