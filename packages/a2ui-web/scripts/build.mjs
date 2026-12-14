/**
 * 把 web 适配层打成可被 Node 与 bundler 直接消费的 ESM。
 *
 * 与 core / react 同一套做法（esbuild + tsc 出声明），区别：
 * - 没有 JSX，也就没有 `jsx` 选项；
 * - 单文件 ESM，不做 splitting：两个入口各自成文件，宿主拿到的是可预测的产物；
 * - `@ui-sdk/core`、`@ui-sdk/web`、`@ui-sdk-a2ui/core` 必须 external ——
 *   自定义元素与协议层都只能有一份实例。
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
  splitting: false,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  // 宿主只装一份 ui-sdk，内联会让自定义元素的原语实例变两份。
  packages: "external",
  sourcemap: true,
  logLevel: "info",
})
