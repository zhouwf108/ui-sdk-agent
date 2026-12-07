import { createApp } from "vue"
import {
  agent,
  announcePage,
  connectPageBridge,
  driver,
  highlight,
  registerWebMcpTools,
} from "./agent"
import App from "./App.vue"
import { router } from "./router"
import "./style.css"

createApp(App).use(router).mount("#app")

/** 开发环境挂到 window，方便在控制台直接调；`agentTask` 用来包住跨多轮 act 的任务。 */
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

/** 浏览器不支持 WebMCP 时是空操作。 */
registerWebMcpTools(agent)

/** `VITE_AGENT_BRIDGE_URL=off` 可关掉桥。 */
connectPageBridge(driver)

// 路由切换后清掉旧高亮并把新地址报给桥（此时 document.title 已是新页面）。
router.afterEach(() => {
  highlight.clear()
  announcePage()
})
