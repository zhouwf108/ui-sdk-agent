import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
//
// 渲染器以 `dist` 发布，所以这里不需要额外的排除项：消费者测试验证的正是
// 「别的宿主装这个包、用别人的构建配置」能不能一起工作。
export default defineConfig({
  plugins: [solid()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
})
