import { registerWebMcpTools as register } from "@ui-sdk-agent/driver/webmcp"
import type { DriverAgent, WebMcpRegistration } from "@ui-sdk-agent/driver"

/** 注册规则在包里，这里只决定注册失败报到哪里。 */
export function registerWebMcpTools(agent: DriverAgent): WebMcpRegistration {
  return register(agent, {
    onError: (error, tool) => {
      console.warn(`[agent] WebMCP 工具 ${tool} 注册失败`, error)
    },
  })
}
