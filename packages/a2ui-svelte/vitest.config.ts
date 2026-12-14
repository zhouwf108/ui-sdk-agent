import { svelte } from "@sveltejs/vite-plugin-svelte"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    /**
     * jsdom 里跑的是浏览器版本：`svelte` 包的 exports 默认会按 Node 条件解析到
     * `index-server.js`，那里 `mount()` 是抛错的桩，测试会整片失败。
     */
    conditions: ["browser"],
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
    include: ["tests/**/*.test.ts"],
    setupFiles: ["test-setup.ts"],
    testTimeout: 10000,
  },
})
