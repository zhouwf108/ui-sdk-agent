#!/usr/bin/env node
/**
 * 一次命令起两个进程：后端 agent 服务 + Vite。
 *
 * `concurrently` 这类依赖只为几十行代码引入不划算，而且这里还需要"先等后端健康检查通过
 * 再起前端"——否则第一屏就发 /api/chat 会撞上看不到的错误。
 *
 *   node scripts/dev.mjs            两个都起
 *   node scripts/dev.mjs --no-web   只起后端（curl 调试用）
 */
import { spawn } from "node:child_process"

const API_HEALTH = "http://127.0.0.1:5181/api/health"
const children = []
let stopping = false

function run(name, command, args) {
  const child = spawn(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  })
  child.on("exit", (code) => {
    if (!stopping && code !== 0) {
      console.error(`[dev] ${name} 退出，码 ${code}，一起停掉。`)
      stop(code ?? 1)
    }
  })
  children.push(child)
  return child
}

function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  process.exitCode = code
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => stop(0))
}

async function waitForServer(attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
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

run("server", process.execPath, ["--env-file-if-exists=.env.local", "server/index.mjs"])

const health = await waitForServer()
const model = health.model
console.log(
  `[dev] agent 服务就绪：${model.kind}${model.kind === "scripted" ? "（未配 key）" : ` · ${model.defaultModel}`} · ` +
    `${health.catalogs.length} 份 catalog（${health.catalogs.map((catalog) => catalog.components).join(" + ")} 个组件）`,
)

if (!process.argv.includes("--no-web")) {
  run("web", process.execPath, ["node_modules/vite/bin/vite.js"])
}
