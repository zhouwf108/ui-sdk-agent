/**
 * 串行化 `@ui-sdk-a2ui/*` 的构建。
 *
 * 用法：
 *   node scripts/build-a2ui.mjs          # 七个包全建（发布、根 typecheck）
 *   node scripts/build-a2ui.mjs vue      # 只建 core + vue（demo 的 predev / prebuild / pretest）
 *
 * demo 只消费自己那个适配器和 core，所以不该按 `@ui-sdk-a2ui/*` 全量建：全量会让启动
 * Vue demo 时顺带重建 web / angular …，而每个包的 `prebuild` 都会先清空 dist，
 * 正在跑的其他 demo 会被连带影响。参数里写适配器名即可，`core` 自动带上。
 *
 * 两个 demo 的 `predev` / `prebuild` / `pretypecheck` / `pretest` 都会触发构建；
 * `pnpm -r` 让它们并行执行时，两个 Vite 进程会撞上同一个项目的构建锁
 * （`Found another Vite build process for this project`）。
 *
 * 这里用 `node_modules/.a2ui-build.lock` 做跨进程互斥：后来者等前者退出再构建。
 * 锁文件超过 5 分钟视为陈旧（例如进程被强杀），直接接管。
 */
import { execFileSync } from "node:child_process"
import { openSync, closeSync, rmSync, statSync, writeSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const lockPath = join(root, "node_modules", ".a2ui-build.lock")
const STALE_MS = 5 * 60 * 1000
const POLL_MS = 250

/** 位置参数是适配器名（`vue` / `web` …）；不给就全建。core 始终包含。 */
const requested = process.argv.slice(2).filter(Boolean)
const filters = requested.length
  ? [...new Set(["core", ...requested])].map((name) => `@ui-sdk-a2ui/${name}`)
  : ["@ui-sdk-a2ui/*"]

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function acquire() {
  for (;;) {
    try {
      const fd = openSync(lockPath, "wx")
      writeSync(fd, String(process.pid))
      closeSync(fd)
      return
    } catch (error) {
      if (error.code !== "EEXIST") throw error
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > STALE_MS) {
          console.warn("a2ui build: 清理超过 5 分钟的陈旧锁")
          rmSync(lockPath, { force: true })
          continue
        }
      } catch {
        // 锁刚好被释放：直接重试
        continue
      }
      sleep(POLL_MS)
    }
  }
}

acquire()
try {
  execFileSync(
    "pnpm",
    ["-r", ...filters.flatMap((filter) => ["--filter", filter]), "build"],
    {
      cwd: root,
      shell: true,
      stdio: "inherit",
    },
  )
} finally {
  rmSync(lockPath, { force: true })
}
