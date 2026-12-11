import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
//
// 渲染器以 `dist` 发布（和 `@ui-sdk/react` 一致），所以这里不需要
// `optimizeDeps.exclude` / `test.server.deps.inline`：node_modules 里已经是 ESM，
// CJS 互操作由 Vite 的预打包统一处理。
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
})
