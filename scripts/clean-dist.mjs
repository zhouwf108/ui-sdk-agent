/**
 * 清空包的 `dist`，由各包的 `prebuild` 调用（工作目录就是包根）。
 *
 * 存在理由：esbuild 与 vite 都**只写不删**，上一次构建留下的 chunk 不会被清理，
 * 下一次 `prepack` 打包时它们会一起进 tarball，而入口根本不引用 —— core 的
 * `0.1.0-beta.1` 就把两个陈旧 chunk（+2 个 map）发了出去。
 *
 * 为什么可以在构建前直接删掉 dist：
 *   - `vite.config.ts` 的 `emptyOutDir: false` 不能改成 `true`：`vue-tsc` 先把 `.d.ts`
 *     写进 `dist`，vite 再清目录就会把它们删掉。所以只能在构建**开始前**清。
 *   - 删除不会让 tsc 误以为产物还在：两包的 tsconfig 都没有开 `incremental` /
 *     `composite`（vue 的 `tsBuildInfoFile` 只是继承来的字段，实际未生效）。
 *     谁要是给 tsconfig.build.json 加上 `composite`，`.d.ts` 可能不再重新生成，
 *     发出去的包就会缺类型声明 —— 加之前先看这里。
 */
import { existsSync, readFileSync, rmSync } from "node:fs"
import { join, resolve } from "node:path"

const ALLOWED_PACKAGE = /^@ui-sdk(-agent|-a2ui)\//

const cwd = resolve(process.cwd())
const manifestPath = join(cwd, "package.json")
if (!existsSync(manifestPath)) {
  throw new Error(`clean-dist 只能在包根运行，当前目录没有 package.json：${cwd}`)
}

// 仓库根也有 package.json：只认名字带本项目 scope 的包，避免误删根目录下的 dist。
if (existsSync(join(cwd, "pnpm-workspace.yaml"))) {
  throw new Error(`clean-dist 不能在仓库根运行：${cwd}`)
}

const { name } = JSON.parse(readFileSync(manifestPath, "utf8"))
if (typeof name !== "string" || !ALLOWED_PACKAGE.test(name)) {
  throw new Error(`clean-dist 只给 @ui-sdk-agent/* 与 @ui-sdk-a2ui/* 的包用，当前是 ${name ?? "(无 name)"}：${cwd}`)
}

rmSync(join(cwd, "dist"), { recursive: true, force: true })
