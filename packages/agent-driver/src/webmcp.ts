import { agentTools } from "./core-adapter"
import type {
  DriverAgent,
  WebMcpOptions,
  WebMcpRegistration,
  WebMcpToolHost,
} from "./types"

/**
 * WebMCP 注册。工具清单、描述、schema 仍用 core 的 `agentTools`，只重写宿主接线。
 *
 * 不能用 core 的 `registerTools`：它靠内部 WeakMap 按 core 的 agent 对象取
 * 带 allow 的 act/query，传进去的是我们的包装对象，取到 undefined，
 * 每次调用只回一句 TypeError。直接注册 core 的 agent 更糟——core.act 不经过
 * driver，`allowStep` 找不到当前 run 会直接放行，策略、确认、任务归属全丢。
 * 所以 execute 走 `agent.act`，让四个入口汇到同一条路。
 *
 * `document.modelContext` 是实验特性，宿主形状收成最小面，测试可注入；
 * 不支持时整段是空操作。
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
