import { svelte } from "@sveltejs/vite-plugin-svelte"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
//
// 渲染器以 `dist` 发布（和 `@ui-sdk/svelte` 一致），所以这里不需要
// `optimizeDeps.exclude` / `test.server.deps.inline`：workspace 软链会被 Vite
// 当成源码处理，`dist` 里的 `.svelte` 由插件直接编译。
export default defineConfig({
  plugins: [svelte()],
  resolve: {
    // 测试跑在 jsdom 里：不指定 browser 条件，`svelte` 会解析到服务端构建，
    // 那里的 `mount()` 是抛错的桩。
    conditions: ["browser"],
    // 同一份 svelte / ui-sdk 只能有一个实例，否则 context 与 agent bridge 会各看一份。
    dedupe: ["svelte", "@ui-sdk/core", "@ui-sdk/svelte", "@ui-sdk-a2ui/core", "@ui-sdk-a2ui/svelte"],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
})
