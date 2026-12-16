#!/usr/bin/env node
/**
 * 一次命令起两个进程：后端 agent 服务 + Vite。
 *
 * `concurrently` 这类依赖只为几十行代码引入不划算，而且这里还需要"先等后端健康检查通过
 * 再起前端"——否则第一屏就发 /api/chat 会撞上看不到的错误。
 *
 *   node scripts/dev.mjs            两个都起
 *   node scripts/dev.mjs --no-web   只起后端（curl 调试用）
 *
 * 两个坑都踩过，所以下面各自有一道防呆：
 * 1. **端口被上一次的进程占着**：健康检查会打到一个不是本脚本起的服务上，看着"就绪"，
 *    实际上它跑的是旧代码（改完代码行为不变，很容易误判）。所以起进程之前先探端口。
 * 2. **Windows 上 `spawn(..., { shell: true })` 多套一层 cmd**：`child.pid` 是 cmd 的，
 *    不是真正 node 的，`kill()` 只杀掉壳，孙子进程留下来继续占端口。这里不开 shell，
 *    结束时用 `taskkill /T` 收整棵树。
 */
import { spawn, spawnSync } from "node:child_process"
import { createConnection } from "node:net"

const API_PORT = Number(process.env.AGENT_PLAYGROUND_PORT ?? 5181)
const WEB_PORT = 5180
const API_HEALTH = `http://127.0.0.1:${API_PORT}/api/health`

const children = []
let stopping = false

function run(name, command, args) {
  const child = spawn(command, args, { stdio: "inherit", env: process.env })
  child.on("exit", (code) => {
    if (stopping) return
    // 收到信号退出时 code 是 null，也算"被关掉"，不必再连锁停一次。
    if (code === 0 || code === null) return
    console.error(`[dev] ${name} 退出，码 ${code}，一起停掉。`)
    stop(code)
  })
  children.push(child)
  return child
}

/** 整棵树一起收：Windows 下只 kill 父进程会留下孙子（Vite 的 esbuild 之类）。 */
function killTree(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  if (process.platform === "win32" && child.pid) {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" })
    return
  }
  child.kill()
}

function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) killTree(child)
  process.exitCode = code
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => stop(0))
}

/** 端口上是否已经有人在听。连上了就说明被占用，连不上就当空闲。 */
function portInUse(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" })
    const done = (inUse) => {
      socket.destroy()
      resolve(inUse)
    }
    socket.setTimeout(600)
    socket.once("connect", () => done(true))
    socket.once("timeout", () => done(false))
    socket.once("error", () => done(false))
  })
}

async function assertFree(port, what, hint) {
  if (!(await portInUse(port))) return
  console.error(`[dev] ${port} 已被占用（${what}），起进程会失败或连到别人的服务上。`)
  console.error(`[dev] ${hint}`)
  process.exit(1)
}async function waitForServer(server, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    if (server.exitCode !== null) {
      // 端口检查过了还退，通常是启动期报错（配置、依赖、端口被抢）。
      throw new Error("后端进程启动后立刻退出，上面那段报错就是原因。")
    }
    try {
      const response = await fetch(API_HEALTH)
      if (response.ok) return await response.json()
    } catch {
      // 还没起来，继续等。
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`后端在 ${attempts * 0.25}s 内没有通过 ${API_HEALTH} 健康检查。`)
}

await assertFree(API_PORT, "agent 服务", "上次的 dev 进程可能没退：先结束它，或换端口（AGENT_PLAYGROUND_PORT=5182）。")

const server = run("server", process.execPath, ["--env-file-if-exists=.env.local", "server/index.mjs"])

const health = await waitForServer(server)
const model = health.model
console.log(
  `[dev] agent 服务就绪：${model.kind}${model.kind === "scripted" ? "（未配 key）" : ` · ${model.defaultModel}`} · ` +
    `${health.catalogs.length} 份 catalog（${health.catalogs.map((catalog) => catalog.components).join(" + ")} 个组件）`,
)

if (!process.argv.includes("--no-web")) {
  if (await portInUse(WEB_PORT)) {
    // 这里已经有子进程了，不能用 process.exit（会把刚起的后端留成孤儿），走 stop 收树。
    console.error(`[dev] ${WEB_PORT} 已被占用（前端），Vite 起不来。`)
    console.error("[dev] 上次的 Vite 可能没退：先结束它，或关掉那个终端。")
    stop(1)
  } else {
    run("web", process.execPath, ["node_modules/vite/bin/vite.js"])
  }
}
