/**
 * @ui-sdk-agent/driver
 *
 * 页面侧入口：`createDriver` 把 core 的 agent 包成带策略、确认、任务作用域和等待的驱动层。
 * 桥的页面客户端在 `/bridge`，MCP 协议层在 `/mcp`，视觉层在 `/affordances` 与 `/highlight`。
 * 服务端（stdio / HTTP）不在本包内，规格见 `docs/protocol.md`。
 */
export { createDriver } from "./driver"
export { createHumanScope } from "./human"
export { DriverError, isDriverError } from "./errors"
export * from "./types"
