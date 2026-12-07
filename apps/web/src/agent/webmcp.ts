import { agentTools } from "@ui-sdk/vue/agent"
import type { DriverAgent } from "@ui-sdk-agent/driver"

/**
 * 浏览器内置 agent（WebMCP）的注册。
 *
 * 为什么不直接用 core 的 `registerTools`：它在内部用 WeakMap 记住「哪个 agent 配了哪把
 * allow」，我们传给它的 driver agent 是包装对象，查表落空，每次调用都变成一条没有信息
 * 的错误。这里用同一份 `agentTools` 自己注册，执行面直接走 driver——
 * 策略、确认、任务作用域因此和桥、MCP 完全一致，不会出现「浏览器这条道绕过确认」。
 */
type ModelContext = {
  registerTool(
    tool: unknown,
    options: { signal: AbortSignal },
  ): Promise<void> | void
}

export function registerWebMcpTools(agent: DriverAgent): () => void {
  const context = (document as Document & { modelContext?: ModelContext }).modelContext
  if (!context) {
    return () => {}
  }

  const controller = new AbortController()

  for (const tool of agentTools) {
    const registered = context.registerTool(
      {
        ...tool,
        // 页面里的标签和文本可能来自用户，`act` 能按下任何按钮（包括删除）
        annotations: {
          readOnlyHint: tool.name === "snapshot",
          untrustedContentHint: true,
          consequentialHint: tool.name === "act",
        },
        // 抛出去的错误到了浏览器 agent 那里只剩一句没有内容的话，所以按失败形状返回
        execute: async (input: Record<string, unknown>) => {
          try {
            if (tool.name === "snapshot") {
              return agent.snapshot()
            }
            if (tool.name === "query") {
              return await agent.query(input as never)
            }
            return await agent.act(input as never, { source: "custom" })
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return tool.name === "act" ? { ok: false, error: { step: 0, message } } : { error: message }
          }
        },
      },
      { signal: controller.signal },
    )
    // 浏览器可能拒绝某些工具（比如权限弹窗被拒）；一个失败不该拖垮其余注册
    Promise.resolve(registered).catch(() => {})
  }

  return () => controller.abort()
}
