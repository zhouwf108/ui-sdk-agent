/** 应用侧唯一 import `@ui-sdk-agent/driver` 的地方；组件和路由只从这里拿应用语义。 */
export { agent, createAppDriver, driver, highlight, humanScope } from "./driver"
export { confirm, asking, type PendingConfirm } from "./confirm"
export { registerWebMcpTools } from "./webmcp"
export { announcePage, connectPageBridge } from "./bridge"
