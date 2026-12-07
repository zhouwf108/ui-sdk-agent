import { createHighlight, type Highlight } from "@ui-sdk-agent/driver/highlight"
import { elementOf } from "@ui-sdk/vue/observe"

/**
 * 逐组件高亮的**宿主适配层**：高亮怎么画、怎么进 top layer、什么时候淡出，
 * 全在 `@ui-sdk-agent/driver/highlight`；这里只补包唯一不知道的东西 ——
 * 「ref 对应页面上哪个元素」。
 *
 * 为什么解析必须留在应用里：`elementOf(ref)` 是 core 的 registry，而它的入口
 * 挂在 `@ui-sdk/vue/observe` 上。把这行搬进包，就等于让驱动包依赖 Vue，
 * 那就没法在 React / 原生页面里复用了。
 *
 * 不再包 `pointAt` / `clearHighlights` 这类转发函数：调用方直接用
 * `highlight.mark(step)` / `highlight.clear()`，少一层同名同义的跳转。
 */
export const highlight: Highlight = createHighlight({
  resolve: (target) => {
    try {
      return elementOf(target.ref)
    } catch {
      return null
    }
  },
})
