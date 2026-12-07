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

/** 交给 driver 的 `allow`：返回前高亮已经画完（包内等一帧 + dwell）。 */
export const pointAt = (step: {
  ref: string
  component?: string
  label?: string
  action?: string
}): Promise<boolean> => highlight.mark(step)

/** 变更落地，让在途标记淡出。 */
export const settle = (ref?: string): void => highlight.settle(ref)

/** 换路由时用：旧页面的元素已经没意义了。 */
export const clearHighlights = (): void => highlight.clear()
