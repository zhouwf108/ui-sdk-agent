/**
 * 串行化 `@ui-sdk-a2ui/*` 的构建。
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
  execFileSync("pnpm", ["-r", "--filter", "@ui-sdk-a2ui/*", "build"], {
    cwd: root,
    shell: true,
    stdio: "inherit",
  })
} finally {
  rmSync(lockPath, { force: true })
}
