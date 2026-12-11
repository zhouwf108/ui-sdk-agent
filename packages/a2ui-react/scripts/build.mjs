/**
 * 把 react 适配层打成可被 Node 与 bundler 直接消费的 ESM。
 *
 * 与 core 同一套做法（esbuild + tsc 出声明），只是多了 JSX：
 * `jsx: "automatic"` 让 `react/jsx-runtime` 成为 external 的裸依赖，
 * 不要求源码里 `import * as React`。类型声明仍由 `tsc -p tsconfig.build.json` 出。
 */
import { build } from "esbuild"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

await build({
  absWorkingDir: root,
  entryPoints: ["src/index.ts", "src/catalog.ts"],
  outdir: "dist",
  outbase: "src",
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  jsx: "automatic",
  jsxImportSource: "react",
  // 宿主只装一份 react / ui-sdk，内联会让原语实例变两份。
  packages: "external",
  sourcemap: true,
  logLevel: "info",
})
