import vue from "@vitejs/plugin-vue"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
//
// 渲染器以 `dist` 发布（和 `@ui-sdk/vue` 一致），所以这里不再需要：
// - `optimizeDeps.exclude`：没有 `.vue` 源码要绕开预打包
// - `optimizeDeps.include: ["validate-color"]`：`@a2ui/web_core` 作为 node_modules 依赖，
//   CJS 互操作由 Vite 的预打包统一处理
// - `test.server.deps.inline`：node_modules 里已经是 ESM
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
})
