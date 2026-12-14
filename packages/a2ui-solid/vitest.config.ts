import { fileURLToPath } from "node:url"
import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vitest/config"

/**
 * Solid 的 JSX 必须由编译器处理（`@solidjs/vite-plugin` 在 vitest 下会自己注入
 * 客户端姿态与依赖内联，不需要额外的 `esbuild` 配置）。
 */
export default defineConfig({
  plugins: [solid()],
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
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["src/test-setup.ts"],
    testTimeout: 10000,
  },
})
