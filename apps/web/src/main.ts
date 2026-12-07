import { createApp } from "vue"
import {
  agent,
  announcePage,
  clearHighlights,
  connectPageBridge,
  driver,
  registerWebMcpTools,
} from "./agent"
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

/** WebSocket 页面桥；VITE_AGENT_BRIDGE_URL=off 可整体关闭。 */
connectPageBridge(driver)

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
