/**
 * 唯一接触 `@a2ui/web_core` 的地方。
 *
 * 这里只 re-export 本包实际用到的入口，不 import 根入口，便于摇树；
 * web_core 的包版本（0.18）与协议版本（1.0）不是一回事，升级时只改这一个文件。
 */
export {
  MessageProcessor,
  RELAXED_VALIDATION,
  STRICT_VALIDATION,
} from "@a2ui/web_core/processing"
export type {
  CapabilitiesOptions,
  ProcessableMessagePayload,
  ProtocolVersion,
  RendererCapabilities,
  RendererErrorMessage,
} from "@a2ui/web_core/processing"

export { NodeResolver } from "@a2ui/web_core/resolution"
export {
  ResolvedBinding,
  WritableBinding,
  isComponentNode,
  isWritable,
} from "@a2ui/web_core/resolution"
export type { ComponentNode, NodeProps, NodeAction } from "@a2ui/web_core/resolution"

export { Catalog } from "@a2ui/web_core/catalog"
export { AgentFunction } from "@a2ui/web_core/catalog"
export type { FunctionImplementation } from "@a2ui/web_core/catalog"

export type { ActionPayload, SurfaceModel, A2uiWarningPayload, A2uiErrorPayload } from "@a2ui/web_core/state"

export { effect, getValue, peekValue } from "@a2ui/web_core/reactivity"

export { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1"
