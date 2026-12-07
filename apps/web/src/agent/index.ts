/**
 * 应用侧唯一允许 import `@ui-sdk-agent/driver` 的地方。
 *
 * 分工：
 * - `driver.ts`   driver 工厂 + 策略（policy / presence / confirm / allow / onStep）、
 *                 `humanScope`、逐组件高亮与整屏轮廓的实例与绑定
 * - `confirm.ts`  把「要人点头」接到页面组件（AgentConfirmHost），并暴露 `asking`
 * - `webmcp.ts`   浏览器内置 agent 的工具注册（与 driver 无关）
 * - `bridge.ts`   WebSocket 页面桥
 *
 * 页面组件、路由、main 只从这里拿应用语义（`agent`、`announcePage`…），
 * 不直接碰 driver 包，也不各自决定策略。新增入口时改这里，而不是散到组件里。
 */
export { agent, createAppDriver, driver, highlight, humanScope } from "./driver"
export { confirm, asking, type PendingConfirm } from "./confirm"
export { registerWebMcpTools } from "./webmcp"
export { announcePage, connectPageBridge } from "./bridge"
