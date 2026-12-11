/**
 * 清空包的 `dist`，由各包的 `prebuild` 调用（工作目录就是包根）。
 *
 * 存在理由：esbuild 与 vite 都**只写不删**，上一次构建留下的 chunk 不会被清理，
 * 下一次 `prepack` 打包时它们会一起进 tarball，而入口根本不引用 —— core 的
 * `0.1.0-beta.1` 就把两个陈旧 chunk（+2 个 map）发了出去。
 *
 * `vite.config.ts` 的 `emptyOutDir: false` 不能改成 `true`：`vue-tsc` 先把 `.d.ts`
 * 写进 `dist`，vite 再清目录就会把它们删掉。所以在构建开始前清，是唯一安全的位置。
 */
import { existsSync, rmSync } from "node:fs"
import { join } from "node:path"

const cwd = process.cwd()
if (!existsSync(join(cwd, "package.json"))) {
  throw new Error(`clean-dist 只能在包根运行，当前目录没有 package.json：${cwd}`)
}

rmSync(join(cwd, "dist"), { recursive: true, force: true })
