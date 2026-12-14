import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    /**
     * 包的 exports 指向 `dist`，但本包测试要跑**源码**：core 在 workspace 里，
     * 直接把两个 entry 别名到 src。顺序有意义：先匹配更长的子路径。
     */
    alias: [
      {
        find: "@ui-sdk-a2ui/core/catalog",
        replacement: fileURLToPath(new URL("../a2ui-core/src/catalog/catalog.ts", import.meta.url)),
      },
      {
        find: /^@ui-sdk-a2ui\/core$/,
        replacement: fileURLToPath(new URL("../a2ui-core/src/index.ts", import.meta.url)),
      },
    ],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/test-setup.ts"],
    testTimeout: 10000,
  },
})
