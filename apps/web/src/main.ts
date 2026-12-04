import { attachBridge } from "@ui-sdk-agent/driver/bridge"
import { createApp } from "vue"
import { agent, driver } from "./agent"
import { clearHighlights } from "./lib/agent-highlight"
import { registerWebMcpTools } from "./lib/webmcp"
import App from "./App.vue"
import { router } from "./router"
import "./style.css"

createApp(App).use(router).mount("#app")

/**
 * 开发环境把 agent 挂到 window 上，方便在控制台直接调试：
 *   window.agent.snapshot()
 *   await window.agent.act({ steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] })
 *   window.agentTask.begin("添加角色并绑定用户")   // 一次跨多轮 act 的任务
 *   window.agentTask.status()
 *   window.agentTask.end()
 */
declare global {
  interface Window {
    agent: typeof agent
    agentTask?: typeof driver.task
  }
}

if (import.meta.env.DEV) {
  window.agent = agent
  window.agentTask = driver.task
}

/** 浏览器内置 agent（WebMCP）里的 snapshot / query / act。不支持的浏览器是空操作。 */
registerWebMcpTools(agent)

/**
 * 页面桥：连本机的 ui-sdk 桥服务（默认 ws://127.0.0.1:5174/__agent），
 * 让 MCP server、脚本、其他本机工具能间接操作这个页面。
 *
 * 不按 dev / 生产区分——要不要开是一条部署决定，用 VITE_AGENT_BRIDGE_URL 控制：
 * 不设就连默认地址，设成 "off" 就完全关闭。服务端才是安全边界（只绑回环、
 * 校验 Origin、可选 token），页面这侧只负责连。
 */
const configured = import.meta.env.VITE_AGENT_BRIDGE_URL as string | undefined
const bridgeUrl = configured && configured.trim() ? configured : "ws://127.0.0.1:5174/__agent"

/** 换路由后把新地址报给桥；连上之前是空操作。 */
let announce = () => {}

export function announcePage(): void {
  announce()
}

if (bridgeUrl !== "off") {
  const token = (import.meta.env.VITE_AGENT_BRIDGE_TOKEN as string | undefined)?.trim()
  const client = attachBridge(driver, {
    url: bridgeUrl,
    ...(token ? { token } : {}),
    announce: () => ({ url: location.href, title: document.title }),
  })
  announce = () => client.announce()
}

/**
 * 换路由后把新地址报给桥。注册在 router.ts 的 afterEach 之后，
 * 所以跑的时候 document.title 已经是新页面的标题。
 *
 * 顺便收掉 agent 的痕迹：旧页面的高亮别再留着。
 */
router.afterEach(() => {
  clearHighlights()
  announcePage()
})
