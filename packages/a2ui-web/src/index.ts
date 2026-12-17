/**
 * @ui-sdk-a2ui/web
 *
 * 把 agent 生成的 A2UI 1.0 声明式 JSON 渲染成 `@ui-sdk/web` 自定义元素。
 *
 * 没有框架运行时：只有 DOM 与自定义元素。组件在注册表里是一个
 * `(ctx) => Element` 的渲染函数，由 `ComponentHost` 调用；每个节点订阅一次自己的
 * `node.props`，变化只更新自己的那一段 DOM。
 *
 * 与 `@ui-sdk-a2ui/react` / `@ui-sdk-a2ui/vue` 共用 `@ui-sdk-a2ui/core` 的协议层与
 * 18 个 basic 组件语义；差异只在响应式桥接（signals → DOM）与部件调用方式。
 *
 * 下面这些 import 是**副作用入口**：注册 `<ui-button>` / `<ui-input>` / `<ui-dialog>` 等
 * 自定义元素。它们必须在创建元素之前执行，所以放在包入口静态引入；`package.json` 的
 * `sideEffects` 也就必须保留 `./dist/index.js`，否则 bundler 会把它们摇掉。
 */
import "@ui-sdk/web/button"
import "@ui-sdk/web/input"
import "@ui-sdk/web/textarea"
import "@ui-sdk/web/field"
import "@ui-sdk/web/checkbox"
import "@ui-sdk/web/radio"
import "@ui-sdk/web/toggle"
import "@ui-sdk/web/slider"
import "@ui-sdk/web/number-input"
import "@ui-sdk/web/password-input"
import "@ui-sdk/web/date-input"
import "@ui-sdk/web/time-input"
import "@ui-sdk/web/tabs"
import "@ui-sdk/web/dialog"
import "@ui-sdk/web/separator"

export {
  createA2ui,
  defineA2uiSurfaceElement,
  A2uiSurface,
  A2uiSurfaceElement,
  ComponentHost,
} from "./install"
export type { A2uiRenderer, A2uiSurfaceElementRenderer, CreateA2uiOptions } from "./install"
export type { A2uiSurfaceHostElement, A2uiSurfaceOptions } from "./surface"
export { NodeRuntime } from "./reactive"
export type { NodeHost, NodeHostFactory } from "./reactive"
export type { A2uiComponentContext, A2uiComponentRenderer, A2uiStyle } from "./types"
export type { A2uiWebHostHooks, A2uiWebRender } from "./types"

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
