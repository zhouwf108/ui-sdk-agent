import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vite"

/**
 * 库模式构建。
 *
 * Solid 的 JSX 必须在构建时编译，所以用 Vite + `@solidjs/vite-plugin` 而不是
 * 纯 esbuild / tsc。产物是 ESM，入口两个：`index.js` 与 `catalog.js`。
 *
 * 四个运行时依赖全部 external：
 * - `solid-js` / `@solidjs/web`：宿主只能有一份，内联会让 signal / owner 分裂；
 * - `@ui-sdk/core` / `@ui-sdk/solid`：部件实例同理，且宿主可能自定义 catalog；
 * - `@ui-sdk-a2ui/core`：协议层由 workspace 包提供，不复制进本包。
 *
 * 类型声明不在这里出：`tsc -p tsconfig.build.json --emitDeclarationOnly` 单独跑，
 * 避免插件与 tsc 抢同一份 `dist`。
 */
export default defineConfig({
  plugins: [solid()],
  build: {
    target: "es2022",
    minify: false,
    sourcemap: true,
    lib: {
      entry: {
        index: "src/index.ts",
        catalog: "src/catalog.ts",
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rolldownOptions: {
      external: [
        /^solid-js(\/|$)/,
        /^@solidjs\/web(\/|$)/,
        /^@ui-sdk\/core(\/|$)/,
        /^@ui-sdk\/solid(\/|$)/,
        /^@ui-sdk-a2ui\/core(\/|$)/,
      ],
    },
  },
})
