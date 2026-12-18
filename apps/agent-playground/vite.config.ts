import tailwindcss from "@tailwindcss/vite"
import vue from "@vitejs/plugin-vue"
import { defineConfig } from "vitest/config"

/**
 * 前端 dev server（5180）把 `/api` 代理到后端 agent 服务（5181）。
 *
 * 两个进程分开是有意的：A2UI 的 agent 侧本来就在服务端（`@a2ui/agent` + 大模型），
 * 渲染侧在浏览器。放进同一个 Vite 进程里省事，但会掩盖"能力声明和消息都是跨网络过去的"
 * 这件事 —— 而这个 demo 恰恰要展示这条链路。
 *
 * SSE 走代理要注意两件事：
 * - Vite 的 http-proxy 默认不缓冲，但上游要带 `X-Accel-Buffering: no`（服务端已发）；
 * - `timeout` 调大，模型首 token 慢的时候别把连接掐了。
 */
const api = { target: "http://127.0.0.1:5181", changeOrigin: false, timeout: 120_000 }

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: { port: 5180, strictPort: true, proxy: { "/api": api } },
  preview: { port: 5180, strictPort: true, proxy: { "/api": api } },
  test: {
    environment: "jsdom",
    // 服务端管线测试自己声明 node 环境（文件头 `@vitest-environment node`）。
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
  },
})
