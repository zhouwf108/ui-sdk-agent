/**
 * 主题层序自测：`color-scheme` 与 `--ui-radius` 必须写在**层外**。
 *
 * 踩过一次：把它们放进 `@layer base`，`web.css`（整体在 `layer(components)` 里）声明的
 * `color-scheme: light dark` 就赢了 —— 系统是深色时页面里的 ui-sdk 组件全变 dark，
 * 而浅色系统下完全看不出来。jsdom 不加载 CSS，所以这里直接读源码看结构。
 */
/// <reference types="node" />
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

// 读源码而不是构建产物：jsdom 里 CSS 不生效，`?raw` 也会被 CSS 管道吃掉（返回空串）。
// app 的 tsconfig 只挂了 `vite/client`，这里用三斜线把 node 类型引进本文件。
// vitest 的 cwd 是 app 根目录；`import.meta.url` 在这里不是 file 协议，取不到盘上的文件。
const css = readFileSync(resolve(process.cwd(), "src/style.css"), "utf8")

/** 去掉注释，再按花括号深度找层外的第一个 `:root { … }` 块。 */
function topLevelRoot(source: string): string | null {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "")
  let depth = 0
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (char === "{") depth += 1
    else if (char === "}") depth -= 1
    else if (depth === 0 && text.startsWith(":root", i)) {
      const start = text.indexOf("{", i) + 1
      let inner = 1
      let end = start
      while (end < text.length && inner > 0) {
        if (text[end] === "{") inner += 1
        else if (text[end] === "}") inner -= 1
        end += 1
      }
      return text.slice(start, end - 1)
    }
  }
  return null
}

describe("主题 token 的层位置", () => {
  it("color-scheme 与 --ui-radius 在层外声明，压得住 web.css", () => {
    const root = topLevelRoot(css)
    expect(root, "style.css 顶层应有一个 :root 块").toBeTruthy()
    expect(root).toContain("color-scheme: light")
    // 不写 light-dark() 就不会跟着系统深色模式翻过去；半径保持和六个 demo 一致。
    expect(root).not.toContain("light dark")
    expect(root).toContain("--ui-radius: 0.6rem")
  })

  it("导入顺序是 layer.css → tailwindcss → web.css layer(components)", () => {
    const order = ["@import \"@ui-sdk/core/layer.css\"", "@import \"tailwindcss\"", "@ui-sdk/core/web.css\" layer(components)"]
    const positions = order.map((needle) => css.indexOf(needle))
    expect(positions.every((index) => index >= 0), "三条导入都应存在").toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })
})
