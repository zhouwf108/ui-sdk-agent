/**
 * @ui-sdk/agent-driver · 入口
 *
 * 草案阶段：只有类型，没有运行时导出。`export type *` 是有意的 ——
 * `types.ts` 里的 `createDriver` / `attachBridge` / `createMcpServer` 目前都是
 * `declare`，如果这里用 `export *`，运行时它们会是 `undefined`，调用时才会炸。
 *
 * 实现落地后，这个文件改成：
 *   export { createDriver } from "./driver"
 *   export { attachBridge, createBridgeServer } from "./bridge"
 *   ...
 * 并把 package.json 的 exports 从 `src/` 切到 `dist/`。
 */
export type * from "./types"
