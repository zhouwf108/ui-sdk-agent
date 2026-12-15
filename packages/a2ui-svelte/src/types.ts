import type { A2uiAction, ComponentNode } from "@ui-sdk-a2ui/core"
import type { Component, Snippet } from "svelte"

/**
 * 每个 A2UI 组件实现收到的唯一 prop。
 *
 * 与 React 适配器的 `A2uiNodeProps`、Vue 适配器的 `defineProps<{ node }>()` 等价：
 * 组件只认节点，所有状态从 dataModel 读、经 `set()` 写回。
 */
export interface A2uiNodeProps {
  node: ComponentNode
}

/** `registry` 里放的就是这种组件：只收 `node`，没有别的 prop。 */
export type A2uiComponent = Component<A2uiNodeProps>

/** `<A2uiSurface>` 的 props（与 React / Vue 版同名）。 */
export interface A2uiSurfaceProps {
  surfaceId: string
  /** 任意组件派发的 action；只要 surfaceId 匹配就回调。 */
  onAction?: (action: A2uiAction) => void
  /** surface 还没有根节点时渲染的内容（React 版的 `placeholder` prop）。 */
  placeholder?: Snippet
}

/** `<A2uiProvider>` 的 props：`store` / `registry` 来自 `createA2ui()`。 */
export interface A2uiProviderProps {
  store: import("@ui-sdk-a2ui/core").A2uiSurfaceStore
  registry: import("@ui-sdk-a2ui/core").ComponentRegistry
  /** 文本渲染钩子；组件里以 `{@render renderText(text)}` 调用。 */
  renderText?: Snippet<[string]>
  /** 媒体兜底钩子；组件里以 `{@render renderMediaFallback(state)}` 调用。 */
  renderMediaFallback?: Snippet<[import("@ui-sdk-a2ui/core").A2uiMediaFallbackState]>
  children?: Snippet
}
