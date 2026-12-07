/**
 * @ui-sdk-agent/driver
 *
 * 页面侧入口：`createDriver` 把 core 的 agent 包成带策略、确认、任务作用域和等待的驱动层。
 * 传输适配器在 `@ui-sdk-agent/driver/bridge` 与 `/mcp`，视觉层在 `/affordances` 与 `/highlight`。
 */
export { createDriver } from "./driver"
export { createHumanScope } from "./human"
export { DriverError, isDriverError } from "./errors"
export * from "./types"
