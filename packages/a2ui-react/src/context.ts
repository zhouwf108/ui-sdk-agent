import { createContext, useContext, type ReactNode } from "react"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"
import type { A2uiHostHooks, A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"

/**
 * 渲染上下文：store、注册表，以及宿主的两个渲染钩子。
 *
 * 钩子返回 `ReactNode`；`renderText` 返回 `null` 表示这段文本不显示，
 * `renderMediaFallback` 返回 `null` 表示这一态交回原生媒体元素。
 */
export interface A2uiContext extends A2uiHostHooks<ReactNode> {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
}

/** 由 `createA2ui().Provider` 提供。 */
export const A2uiContextValue = createContext<A2uiContext | null>(null)

/** 递归深度：`ComponentHost` 每下钻一层 +1，用来兜住畸形数据。 */
export const A2uiDepthContext = createContext(0)

export function useA2uiContext(): A2uiContext {
  const context = useContext(A2uiContextValue)
  if (!context) {
    throw new A2uiRenderError(
      "NO_CONTEXT",
      "A2UI components must be rendered inside <A2uiProvider> from createA2ui().",
    )
  }
  return context
}

export function useA2uiDepth(): number {
  return useContext(A2uiDepthContext)
}
