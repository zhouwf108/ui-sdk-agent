import { createAgent, type AgentAction } from "@ui-sdk/core/agent"

/** core 的 `agentTools` 只从这里出去：包内其他模块不直接 import core。 */
export { agentTools } from "@ui-sdk/core/agent"

/** core 的 agent 实例；只在这里出现，其他模块一律用 `CoreAgent`。 */
export type CoreAgent = ReturnType<typeof createAgent>

/** core 的 `allow` 形状，与本包内部用的签名一致。 */
export type CoreAllow = (
  step: AgentAction,
  context: { signal: AbortSignal },
) => boolean | Promise<boolean>

/**
 * 造 agent 的接缝。测试传自己的实现，生产用 `createCoreAgent`；
 * 这样 driver 的单测不必真的渲染 ui-sdk 组件。
 */
export type AgentFactory = (allow: CoreAllow, timeoutMs?: number) => CoreAgent

/**
 * core 的引用只落在这一处。
 *
 * 之所以收敛在这里：core 还在 beta，类型与导出随时可能调整；升级时只改这一个文件，
 * 其余代码看到的是本包的 `CoreAgent` 别名。
 */
export const createCoreAgent: AgentFactory = (allow, timeoutMs) =>
  timeoutMs === undefined ? createAgent({ allow }) : createAgent({ allow, timeout: timeoutMs })
