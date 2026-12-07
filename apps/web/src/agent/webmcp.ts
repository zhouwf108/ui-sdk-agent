import { registerWebMcpTools as register } from "@ui-sdk-agent/driver/webmcp"
import type { DriverAgent, WebMcpRegistration } from "@ui-sdk-agent/driver"

/**
 * 浏览器内置 agent（WebMCP）的注册。
 *
 * 注册规则都在包里：为何不用 core 的 `registerTools`、annotations 怎么标、
 * 失败为何按返回形状而不是抛异常、宿主不支持时为何静默。
 * 这里只留应用能决定的一件事——注册失败时报到哪里。
 */
export function registerWebMcpTools(agent: DriverAgent): WebMcpRegistration {
  return register(agent, {
    onError: (error, tool) => {
      console.warn(`[agent] WebMCP 工具 ${tool} 注册失败`, error)
    },
  })
}
