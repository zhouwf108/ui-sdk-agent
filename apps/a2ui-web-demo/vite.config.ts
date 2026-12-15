import { defineConfig } from "vitest/config"

// https://vite.dev/config/
//
// 纯 TS + DOM，没有框架插件。渲染器以 `dist` 发布（和 `@ui-sdk/web` 一致），
// demo 的消费者测试直接 import 包入口；`@ui-sdk/web` 的元素由包入口副作用注册。
export default defineConfig({
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
})
