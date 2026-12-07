/**
 * 应用侧唯一允许 import `@ui-sdk-agent/driver` 的地方。
 *
 * 分工：
 * - `driver.ts`   createDriver + policy / presence / confirm / allow，以及两套视觉层的实例
 * - `highlight.ts` 包不懂的那一件事：ref → 元素（`elementOf`）
 * - `confirm.ts`  把「要人点头」接到页面组件（AgentConfirmHost）
 * - `webmcp.ts`   浏览器内置 agent 的工具注册
 * - `bridge.ts`   WebSocket 页面桥
 *
 * 页面组件、路由、main 只从这里拿应用语义（`agent`、`raiseFrame`、`announcePage`…），
 * 不直接碰 driver 包，也不各自决定策略。新增入口时改这里，而不是散到组件里。
 */
export { agent, createAppDriver, driver, raiseFrame, withPersonPresent } from "./driver"
export { clearHighlights, highlight, pointAt, settle } from "./highlight"
export {
  answerPerson,
  askPerson,
  asking,
  canAskPerson,
  resetPerson,
  setConfirmHost,
  type PendingConfirm,
} from "./confirm"
export { registerWebMcpTools } from "./webmcp"
export { announcePage, connectPageBridge } from "./bridge"
