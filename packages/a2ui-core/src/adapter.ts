/**
 * 唯一接触 `@a2ui/web_core` 的地方。
 *
 * 这里只 re-export 本包实际用到的入口，不 import 根入口，便于摇树；
 * web_core 的包版本（0.18）与协议版本（1.0）不是一回事，升级时只改这一个文件。
 */
export {
  A2uiIntegrityError,
  MessageProcessor,
  RELAXED_VALIDATION,
  STRICT_VALIDATION,
} from "@a2ui/web_core/processing"
export type {
  CapabilitiesOptions,
  ExecutionContext,
  ProcessableMessagePayload,
  ProtocolVersion,
  RendererCapabilities,
  RendererErrorMessage,
  ValidationConfig,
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

/**
 * 协议 1.0 的标准 `$defs`（`DynamicString` / `DynamicNumber` / `Child` …）。
 *
 * 只给 `catalog-build.ts` 校验自定义 catalog 的 `$ref` 用：web_core 对解析不到的
 * `$ref` 是**宽容**的（当成无类型属性），拼错一个 def 名在渲染期也不报错，
 * 所以这份名单是我们能提前拦住它的唯一依据。
 */
export { V10_STANDARD_DEFS } from "@a2ui/web_core/v1_0"

export { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1"
