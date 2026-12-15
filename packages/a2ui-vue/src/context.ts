import { inject, provide, type InjectionKey, type VNodeChild } from "vue"
import type { A2uiHostHooks, ComponentRegistry, A2uiSurfaceStore } from "@ui-sdk-a2ui/core"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"

/**
 * 渲染上下文：store、注册表，以及宿主的两个渲染钩子。
 *
 * 钩子的返回值是 Vue 的 `VNodeChild`；`renderText` 返回 `null` 表示这段文本不显示，
 * `renderMediaFallback` 返回 `null` 表示这一态交回原生媒体元素。
 */
export interface A2uiContext extends A2uiHostHooks<VNodeChild> {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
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
