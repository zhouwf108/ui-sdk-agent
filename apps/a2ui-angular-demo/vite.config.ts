import { transformAsync } from "@babel/core"
import type { Plugin, TransformResult } from "vite"
import { defineConfig } from "vitest/config"

/**
 * Angular Linker：把 node_modules 里的 **partial 声明** 链成运行时代码。
 *
 * Angular 的库（`@angular/*`、`@ui-sdk/angular`）发布的是 `ɵɵngDeclare*` 形式，
 * 正常由 Angular CLI 的 linker 在构建时转换。这里没有 CLI：demo 的组件由 `ngc`
 * 预编译，Vite 只负责打包，所以库里的 partial 声明必须自己链一次。
 *
 * 不链的后果不是构建报错，而是浏览器里 `providedIn: "platform"` 的类在 bootstrap 时
 * 触发 JIT，随后抛 “JIT compilation failed for injectable class …” —— 页面纯白。
 * 消费者测试因为显式 import 了 `@angular/compiler`（JIT 可用），覆盖不到这个问题。
 */
function angularLinker(): Plugin {
  return {
    name: "a2ui-angular-linker",
    enforce: "pre",
    async transform(code, id) {
      if (!id.includes("node_modules") || !code.includes("ɵɵngDeclare")) return null

      const result = await transformAsync(code, {
        filename: id,
        configFile: false,
        babelrc: false,
        sourceMaps: true,
        plugins: [["@angular/compiler-cli/linker/babel", { linkerJitMode: false }]],
      })
      if (!result?.code) return null

      // Babel 的 EncodedSourceMap 把 `names` 声明为 `readonly string[]`，Rolldown 的
      // SourceMapInput 要求可变数组；运行期形状一致，只是类型定义不同，这里窄转一次。
      return {
        code: result.code,
        map: result.map
          ? (result.map as unknown as NonNullable<TransformResult["map"]>)
          : null,
      }
    },
  }
}

export default defineConfig({
  plugins: [angularLinker()],
  build: {
    target: "es2022",
  },
  optimizeDeps: {
    // 预打包（esbuild）发生在插件管线之前，会把 partial 声明原样缓存下来。
    // 这些包必须走 transform 管线，才能被上面的 linker 处理。
    exclude: [
      "@angular/common",
      "@angular/compiler",
      "@angular/core",
      "@angular/platform-browser",
      "@ui-sdk/angular",
    ],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/test-setup.ts"],
    testTimeout: 15000,
  },
})
