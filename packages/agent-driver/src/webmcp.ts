import { agentTools } from "./core-adapter"
import type {
  DriverAgent,
  WebMcpOptions,
  WebMcpRegistration,
  WebMcpToolHost,
} from "./types"

/**
 * 浏览器内置 agent（WebMCP）的注册。
 *
 * 为什么不直接用 core 的 `registerTools`：它在内部用 WeakMap 记住「哪个 agent
 * 配了哪把 allow」，而 driver 的 agent 是包装对象，查表落空，每次调用都退化成
 * 一条没有信息的错误。这里用同一份 `agentTools` 自己注册，执行面直接走 driver——
 * 策略、确认、任务作用域因此和桥、MCP 完全一致，不会出现「浏览器这条道绕过确认」。
 *
 * 纯 DOM：`document.modelContext` 是实验特性，所以宿主形状收成最小面，
 * 测试可以塞一个假的；宿主不支持时整段是空操作，不抛错。
 */
export function registerWebMcpTools(
  agent: DriverAgent,
  options: WebMcpOptions = {},
): WebMcpRegistration {
  const doc = options.document ?? (typeof document === "undefined" ? undefined : document)
  const host: WebMcpToolHost | null | undefined =
    options.context !== undefined
      ? options.context
      : (doc as (Document & { modelContext?: WebMcpToolHost }) | undefined)?.modelContext

  if (!host) {
    return () => {}
  }

  const controller = new AbortController()
  const link = () => controller.abort()
  options.signal?.addEventListener("abort", link, { once: true })

  const failed = (error: unknown, tool: string) => {
    options.onError?.(error, tool)
  }

  for (const tool of agentTools) {
    try {
      const registered = host.registerTool(
        {
          ...tool,
          // 页面里的标签和文本可能来自用户；`act` 能按下任何按钮（包括删除）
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
              return tool.name === "act"
                ? { ok: false, error: { step: 0, message } }
                : { error: message }
            }
          },
        },
        { signal: controller.signal },
      )
      // 浏览器可能拒绝某些工具（比如权限弹窗被拒）；一个失败不该拖垮其余注册
      Promise.resolve(registered).catch((error) => failed(error, tool.name))
    } catch (error) {
      failed(error, tool.name)
    }
  }

  return () => {
    options.signal?.removeEventListener("abort", link)
    controller.abort()
  }
}
