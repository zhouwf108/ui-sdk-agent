import type { ComponentNode } from "./adapter"

/** A2UI 消息原样透传给 `MessageProcessor`，这里不重建协议类型。 */
export type A2uiMessage = Record<string, unknown>

/** Dynamic* 求值后的值。子节点位置上是 `ComponentNode`，动作位置上是函数。 */
export type A2uiPropValue = unknown

/** 组件属性，键与 A2UI payload 一致（含 `@accessibility` / `@checks` 等指令键）。 */
export type A2uiProps = Record<string, A2uiPropValue>

/** 渲染器 → agent 的 action，字段与 A2UI 1.0 一致。 */
export interface A2uiAction {
  name: string
  surfaceId: string
  sourceComponentId: string
  timestamp: string
  context: Record<string, unknown>
  catalogId?: string
  userMessage?: string
  metadata?: Record<string, unknown>
  [key: string]: unknown
}

export type A2uiValidationSeverity = "error" | "warning" | "info"

/** `@checks` 的求值结果，由 web_core 的 binder 注入到组件属性上。 */
export interface A2uiValidationResult {
  valid: boolean
  message: string
  code?: string
  severity: A2uiValidationSeverity
}

/** `@accessibility` 求值后的形态。 */
export interface A2uiAccessibility {
  label?: string
  description?: string
  live?: "off" | "polite" | "assertive"
  hidden?: boolean
}

/** 一个节点的属性快照：已解包的值 + 受控写回函数。 */
export interface ResolvedNodeProps {
  values: A2uiProps
  setters: Record<string, (value: A2uiPropValue) => void>
}

/** 子节点的统一视图。 */
export interface A2uiChildRef {
  node: ComponentNode
  /** 该子节点所处的数据作用域，模板列表里就是 `/items/0` 这种。 */
  basePath: string
}

/**
 * 组件的 catalog 声明片段。`catalogFromRegistry()` 用它拼 1.0 catalog 文档。
 *
 * 只接受显式 JSON Schema：不做 TS 类型 → schema 的推导（理由见 `catalog-build.ts`）。
 */
export interface A2uiComponentSchema {
  description?: string
  /** 组件自身属性，**不含** `component`（由 `defineCatalog` 注入）。 */
  properties?: Record<string, unknown>
  /** 除 `component` 之外必填的属性名。 */
  required?: readonly string[]
  unevaluatedProperties?: boolean
}

/**
 * 组件定义。`component` 在 core 里是 `unknown`：core 不认识任何框架组件，
 * 由 `a2ui-vue` / 将来的 `a2ui-react` 各自解释。
 */
export interface A2uiComponentDefinition {
  /** A2UI payload 里的 `component` 值，如 `"Text"`。 */
  name: string
  /** 框架组件。 */
  component: unknown
  /** 供 `catalog.json` 与调试使用。 */
  description?: string
  allowedParents?: readonly string[]
  allowedChildren?: readonly string[]
  /** 要参与 `catalogFromRegistry()` 生成 catalog 时必须提供。 */
  schema?: A2uiComponentSchema
}

export type Unsubscribe = () => void
