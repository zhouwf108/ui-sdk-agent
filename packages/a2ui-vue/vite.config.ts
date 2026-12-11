import vue from "@vitejs/plugin-vue"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"

/**
 * 只做库构建；测试配置在 `vitest.config.ts`，两者互不干扰。
 *
 * - 两个入口：`.` 与 `./catalog`，对应 package.json 的 exports。
 * - 所有 ui-sdk / web_core / vue 都 external：宿主必须只装一份，
 *   否则 `@ui-sdk/core` 的注册表会出现两个实例，agent bridge 的 `snapshot()` 直接空掉。
 * - `emptyOutDir: false`：声明文件由 `vue-tsc` 先写进同目录。
 */
export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: true,
    minify: false,
    lib: {
      entry: {
        index: fileURLToPath(new URL("src/index.ts", import.meta.url)),
        catalog: fileURLToPath(new URL("src/catalog.ts", import.meta.url)),
      },
      formats: ["es"],
    },
    rolldownOptions: {
      external: ["vue", /^@ui-sdk\//, /^@ui-sdk-a2ui\//, /^@a2ui\//],
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
})
