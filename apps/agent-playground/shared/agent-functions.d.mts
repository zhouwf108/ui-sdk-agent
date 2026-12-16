/** 与 `agent-functions.mjs` 一一对应的类型声明；形状对齐 `createUiSdkCatalog` 的 `agentFunctions`。 */

export interface AgentFunctionDeclarationSpec {
  name: string
  description?: string
  returnType?: string
  schema?: Record<string, unknown>
  requiresUserActivation?: boolean
}

export declare const AGENT_FUNCTION_DECLARATIONS: readonly AgentFunctionDeclarationSpec[]
