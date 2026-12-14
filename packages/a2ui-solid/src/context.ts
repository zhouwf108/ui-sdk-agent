import { createContext, useContext } from "solid-js"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"
import type { A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"

export interface A2uiContext {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
  /**
   * 宿主可选的文本渲染钩子：拿到 A2UI `Text` 的纯文本，返回自定义节点/HTML。
   * 默认不启用 —— Markdown 是渲染策略，不该成为本包的硬依赖。
   */
  renderText?: (text: string) => unknown
}

/**
 * 由 `createA2ui().Provider` 提供。
 *
 * Solid 2 的 context 本身就是 Provider（`<A2uiContextValue value={...}>`），
 * 没有 React 的 `.Provider` 属性。默认值用 `null` 而不是「无默认」：
 * 缺 Provider 时由 `useA2uiContext()` 抛本包自己的错误码，与 Vue / React 版一致。
 */
export const A2uiContextValue = createContext<A2uiContext | null>(null)

/** 递归深度：`ComponentHost` 每下钻一层 +1，用来兜住畸形数据。 */
export const A2uiDepthContext = createContext<number>(0)

export function useA2uiContext(): A2uiContext {
  const context = useContext(A2uiContextValue)
  if (!context) {
    throw new A2uiRenderError(
      "NO_CONTEXT",
      "A2UI components must be rendered inside the Provider returned by createA2ui().",
    )
  }
  return context
}

export function useA2uiDepth(): number {
  return useContext(A2uiDepthContext)
}
