/**
 * 框架无关的核心层。
 *
 * 硬约束：本目录（`src/core/**`）不得出现 `from "vue"`，也不得出现 `.vue` 引用。
 * 这样将来做 `@ui-sdk-a2ui/react` / `a2ui-svelte` 时，
 * 这一层是原样搬走，而不是重写第二份协议实现。
 */
export type {
  A2uiAccessibility,
  A2uiAction,
  A2uiChildRef,
  A2uiComponentDefinition,
  A2uiComponentSchema,
  A2uiMessage,
  A2uiProps,
  A2uiPropValue,
  A2uiValidationResult,
  A2uiValidationSeverity,
  ResolvedNodeProps,
  Unsubscribe,
} from "./types"

export { A2uiRenderError, fromErrorPayload, toA2uiIssue } from "./errors"
export type { A2uiIssue, A2uiIssueCode } from "./errors"

export { toWireMessage } from "./outbound"
export type {
  A2uiAgentFunctionCall,
  A2uiFunctionCall,
  A2uiOutboundAction,
  A2uiOutboundError,
  A2uiOutboundMessage,
  A2uiRendererFunctionResponse,
} from "./outbound"

export { ComponentRegistry, defineA2uiComponent } from "./registry"
export {
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  defineCatalog,
} from "./catalog-build"
export type {
  A2uiCatalogComponentSpec,
  A2uiCatalogFunctionSpec,
  A2uiCatalogSpec,
  A2uiDefinedCatalog,
} from "./catalog-build"
export { CONTRACT_COMMON_PROPS, assertComponentContract, componentContract } from "./contract"
export type { A2uiComponentContract } from "./contract"
export { accessibilityOf, ariaAttributesOf, revealOf, validationOf } from "./validation"
export type { ValidationReveal, ValidationView } from "./validation"
export {
  MAX_RENDER_DEPTH,
  childNodeOf,
  childNodesOf,
  childRefsOf,
  collectChildNodes,
} from "./children"
export {
  enumProp,
  hasSetter,
  numberProp,
  readNodeProps,
  stringProp,
  unwrapValue,
} from "./binding"
export { builtinFunctionNames, builtinFunctions, hasBuiltinFunction } from "./functions"
export {
  asBoolean,
  asNumber,
  asStringList,
  asText,
  hasFieldContent,
  invalidOf,
  isoBound,
  writeBack,
} from "./inputs"
export type { CancelableDetails, Setter } from "./inputs"
export {
  STACK_GAP,
  buttonStyle,
  captionStyle,
  cardStyle,
  chipStyle,
  chipsGroupStyle,
  errorSlotStyle,
  imageVariantStyle,
  invalidFieldStyle,
  stackGap,
  videoStyle,
} from "./defaults"
export {
  alignItems,
  camelStyle,
  flexDirection,
  justifyContent,
  listStyle,
  stackStyle,
  weightStyle,
  withWeight,
} from "./layout"
export { tabEntriesOf } from "./tabs"
export type { A2uiTabEntry } from "./tabs"
export { ICON_NAMES, ICON_PATHS, iconPathOf, isIconName } from "./icons"
export type { IconName } from "./icons"
export type { A2uiHostHooks } from "./host"
export { isSafeMediaUrl, safeMediaUrl, mediaFallbackStateOf } from "./media"
export type { A2uiMediaFallbackState, A2uiMediaStatus } from "./media"
export { A2uiSurfaceStore } from "./surface"
export type { A2uiCapabilitiesOptions, A2uiProcessOptions, A2uiSurfaceStoreOptions } from "./surface"
export {
  UI_SDK_CATALOG_ID,
  createUiSdkCatalog,
  uiSdkCatalog,
  uiSdkCatalogJson,
} from "./catalog/catalog"
export type { CreateUiSdkCatalogOptions } from "./catalog/catalog"

/**
 * 适配层入口：框架渲染器（Vue / React / Svelte）直接接触的协议对象。
 *
 * 这些不是“内部实现”——`ComponentNode`、`effect`、`peekValue` 是每个适配器
 * 把 web_core 的信号桥到自身响应式系统时都要用的东西。
 */
export {
  Catalog,
  MessageProcessor,
  NodeResolver,
  RELAXED_VALIDATION,
  STRICT_VALIDATION,
  ResolvedBinding,
  WritableBinding,
  basicCatalog,
  effect,
  getValue,
  isComponentNode,
  isWritable,
  peekValue,
} from "./adapter"
export type {
  ActionPayload,
  A2uiErrorPayload,
  A2uiWarningPayload,
  ComponentNode,
  FunctionImplementation,
  NodeAction,
  NodeProps,
  ProcessableMessagePayload,
  RendererErrorMessage,
  SurfaceModel,
} from "./adapter"
