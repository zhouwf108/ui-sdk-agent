import { createContext } from "svelte"
import type { Snippet } from "svelte"
import type { A2uiMediaFallbackState, A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"

/**
 * 渲染器上下文。
 *
 * Svelte 5 的 `createContext()` 是 `setContext` / `getContext` 的类型安全写法：
 * 拿到一对 getter / setter，key 不需要在包外可见。`setContext` 只能在组件初始化
 * 期间调用，因此 `<A2uiProvider>` 是唯一注入点；SSR 里同样可用（不依赖 DOM）。
 *
 * 两个钩子都是**带参数的 snippet**：`renderText` 收文本，`renderMediaFallback` 收状态，
 * 组件里直接 `{@render renderText(text)}`，不需要 `createRawSnippet` 拼字符串。
 */
export interface A2uiContext {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
  renderText?: Snippet<[string]>
  renderMediaFallback?: Snippet<[A2uiMediaFallbackState]>
}

const [readA2uiContext, writeA2uiContext, hasA2uiContext] = createContext<A2uiContext>()

/** 由 `<A2uiProvider>` 在初始化期间调用。 */
export function provideA2ui(context: A2uiContext): void {
  writeA2uiContext(context)
}

export function getA2uiContext(): A2uiContext {
  if (!hasA2uiContext()) {
    throw new A2uiRenderError(
      "NO_CONTEXT",
      "A2UI components must be rendered inside <A2uiProvider> from @ui-sdk-a2ui/svelte.",
    )
  }
  return readA2uiContext()
}

/**
 * 递归深度：`ComponentHost` 每下钻一层 +1，用来兜住畸形数据。
 *
 * 独立于渲染器上下文：宿主可以只包一层 `A2uiProvider`，深度由
 * `ComponentHost` 自己逐层提供，不需要在每个 surface 上手动重置。
 */
const [readA2uiDepth, writeA2uiDepth, hasA2uiDepth] = createContext<number>()

export function provideA2uiDepth(depth: number): void {
  writeA2uiDepth(depth)
}

export function getA2uiDepth(): number {
  return hasA2uiDepth() ? readA2uiDepth() : 0
}
