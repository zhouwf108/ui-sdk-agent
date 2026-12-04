import { defineConfig, mergeConfig } from "vitest/config"
import viteConfig from "./vite.config"

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      css: false,
      // 这些用例会等 ui-sdk 的过渡帧（弹窗开合、焦点迁移），并行跑时单条会到 7s 上下，
      // 默认 5s 会假失败。
      testTimeout: 20000,
      hookTimeout: 20000,
    },
  })
)
