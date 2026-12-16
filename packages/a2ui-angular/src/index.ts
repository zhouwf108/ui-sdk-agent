/**
 * @ui-sdk-a2ui/angular
 *
 * 把 agent 生成的 A2UI 1.0 声明式 JSON 渲染成 `@ui-sdk/angular` 部件。
 *
 * 只做渲染：生成交给 `@a2ui/agent`，组件交给 `@ui-sdk/angular`，传输交给宿主。
 * 渲染出来的每个控件都是 ui-sdk 部件，因此会自动出现在 `createAgent().snapshot()` 里 ——
 * 同一个界面既能被 agent 生成，也能被 agent 操作。
 *
 * 与 `@ui-sdk-a2ui/react` / `@ui-sdk-a2ui/vue` 共用 `@ui-sdk-a2ui/core` 的协议层与
 * 18 个 basic 组件语义，差异只在响应式桥接（Preact signals → Angular signal）
 * 与部件调用方式（Angular 用属性指令 + AOT 编译的模板）。
 */
export { createA2ui, provideA2ui, A2uiSurface, ComponentHost } from "./install"
export type { A2uiRenderer, CreateA2uiOptions } from "./install"
export { A2uiDepthInjectors } from "./ComponentHost"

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
import type { ComponentNode } from "@ui-sdk-a2ui/core"

/**
 * 每个 A2UI 组件实现收到的唯一数据（组件里落成 `input.required<ComponentNode>()`）。
 *
 * 自定义 catalog 组件与各内置组件用的是同一个约定：只认节点，所有状态从 dataModel 读、
 * 经 `set()` 写回，组件不保留本地副本。
 */
export interface A2uiNodeProps {
  node: ComponentNode
}

export { builtinFunctionNames, builtinFunctions, hasBuiltinFunction } from "@ui-sdk-a2ui/core"
export { A2uiRenderError, toA2uiIssue } from "@ui-sdk-a2ui/core"
export type { A2uiIssue, A2uiIssueCode } from "@ui-sdk-a2ui/core"
export { MAX_RENDER_DEPTH, childNodesOf, childNodeOf, collectChildNodes } from "@ui-sdk-a2ui/core"
export { accessibilityOf, ariaAttributesOf, validationOf } from "@ui-sdk-a2ui/core"
export type { ValidationView } from "@ui-sdk-a2ui/core"

/**
 * 适配层入口。
 *
 * React 版的 `useA2uiNode` / `useSurfaceRoot` 是 hook，这里换成在构造/字段初始化里调用的
 * 普通函数（返回 signal），用法一致：`useA2uiNode(this.node)`。
 */
export { useA2uiNode, useSurfaceRoot, useSurfaceActions } from "./reactive"
export type { A2uiNodeView } from "./reactive"
export { A2uiAttrs } from "./attrs"
export {
  A2UI_CONTEXT,
  A2UI_DEPTH,
  A2UI_RENDERER,
  provideA2uiContext,
  provideA2uiEnvironment,
  injectA2uiContext,
  injectA2uiDepth,
} from "./context"
export type { A2uiContext, A2uiRendererLike } from "./context"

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
