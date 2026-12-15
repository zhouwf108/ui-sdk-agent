import { spawn, execFileSync } from "node:child_process"
import { existsSync, rmSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

/**
 * Angular demo 的 dev 启动器。
 *
 * `index.html` 引用的是 `/.ngc/main.js`：demo 的组件必须先由 `ngc` 做 AOT 编译，
 * 浏览器才能拿到没有装饰器和模板的 ESM。`vite` 本身不编译 Angular 模板，
 * 所以 `dev` 不能只起 Vite —— 那会直接 404 `/.ngc/main.js`。
 *
 * 这里用 `ngc --watch` 持续编译，等首个 `main.js` 落盘后再起 Vite；
 * 改 `src/` 时 ngc 重新写 `.ngc`，Vite 监听产物并整页刷新。
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
process.chdir(root)

// `.ngc` 是纯产物。先清掉，避免上一次的旧 `main.js` 让 Vite 在本次编译完成前就开始服务。
rmSync(resolve(root, ".ngc"), { recursive: true, force: true })

const children = []
let stopping = false

function stop(code) {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (!child.pid) continue
    if (process.platform === "win32") {
      // shell 启动的 ngc 是 cmd 的子进程，只 kill 父进程会留下它。
      try {
        execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" })
      } catch {
        // 已经退出
      }
    } else {
      child.kill("SIGTERM")
    }
  }
  process.exit(code)
}

function start(command, args, name) {
  const child = spawn(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  })
  children.push(child)
  child.on("exit", (code) => {
    if (stopping) return
    console.error(`[dev] ${name} 退出（code ${code ?? "unknown"}）`)
    stop(code ?? 1)
  })
  return child
}

process.on("SIGINT", () => stop(0))
process.on("SIGTERM", () => stop(0))

start("ngc", ["-p", "tsconfig.app.json", "--watch"], "ngc")

const entry = resolve(root, ".ngc/main.js")
const deadline = Date.now() + 60_000
while (!existsSync(entry)) {
  if (Date.now() > deadline) {
    console.error("[dev] 等待 .ngc/main.js 超时：检查 ngc 的输出。")
    stop(1)
  }
  await delay(100)
}

// `pnpm dev -- --port 5199` 会把分隔符也传进来；Vite 不认它。
start("vite", process.argv.slice(2).filter((arg) => arg !== "--"), "vite")
