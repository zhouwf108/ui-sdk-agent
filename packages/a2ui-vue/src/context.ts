import { inject, provide, type InjectionKey } from "vue"
import type { ComponentRegistry, A2uiSurfaceStore } from "@ui-sdk-a2ui/core"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"

export interface A2uiContext {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
  /**
   * 宿主可选的文本渲染钩子：拿到 A2UI `Text` 的纯文本，返回自定义节点/HTML。
   * 默认不启用 —— Markdown 是渲染策略，不该成为本包的硬依赖。
   */
  renderText?: (text: string) => unknown
}

export const A2UI_CONTEXT: InjectionKey<A2uiContext> = Symbol("a2ui-vue")

export function provideA2uiContext(context: A2uiContext): void {
  provide(A2UI_CONTEXT, context)
}

export function useA2uiContext(): A2uiContext {
  const context = inject(A2UI_CONTEXT, null)
  if (!context) {
    throw new A2uiRenderError(
      "NO_CONTEXT",
      "A2UI components must be used inside an app that installed createA2ui() or <A2uiSurface>.",
    )
  }
  return context
}
