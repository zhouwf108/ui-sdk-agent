/**
 * 把 core 打成可被 Node 与 bundler 直接消费的 ESM。
 *
 * 为什么不用 tsc 出 JS：源码里的相对导入没写扩展名（`./adapter`），
 * tsc 原样输出后 Node ESM 解析不了。esbuild 在打包时就把它们抹平，
 * 裸依赖用 `packages: "external"` 留给消费方（`@a2ui/web_core` 不能被内联，
 * 否则渲染器和 agent 两侧会各有一份 catalog 类型/实例）。
 *
 * 类型声明仍由 `tsc -p tsconfig.build.json` 出：声明里的无扩展名相对路径
 * 是 TS 自己能解析的，不需要运行时那一套。
 */
import { build } from "esbuild"
import { copyFileSync, mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

await build({
  absWorkingDir: root,
  entryPoints: ["src/index.ts", "src/catalog/catalog.ts"],
  outdir: "dist",
  outbase: "src",
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  // 裸依赖保持 external：web_core 必须由消费方去重，node 内置同理。
  packages: "external",
  sourcemap: true,
  logLevel: "info",
})

// `./catalog.json` 子路径导出的文件放在 `dist/catalog/`，与 catalog 入口块同目录。
// （不提供「文件 URL 常量」：入口块位置会随打包形态变化，bundler 还会重写 import.meta.url。）
mkdirSync(resolve(root, "dist/catalog"), { recursive: true })
copyFileSync(resolve(root, "src/catalog/ui-sdk.v1.json"), resolve(root, "dist/catalog/ui-sdk.v1.json"))
