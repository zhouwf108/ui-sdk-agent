import {
  InjectionToken,
  inject,
  makeEnvironmentProviders,
  type EnvironmentProviders,
  type Provider,
} from "@angular/core"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"
import type { A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"

/**
 * 渲染器给组件树的东西。
 *
 * React 版是 `A2uiContextValue.Provider`，Vue 版是 `app.provide(A2UI_CONTEXT, …)`；
 * Angular 版用 `InjectionToken` + `provideA2ui()`，两种写法都支持
 * （`provideA2ui(a2ui)` 与 `provideA2ui({ catalogs, … })`）。
 */
export interface A2uiContext {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
  /**
   * 宿主可选的文本渲染钩子：拿到 A2UI `Text` 的纯文本，返回要显示的内容。
   * 默认不启用 —— Markdown 是渲染策略，不该成为本包的硬依赖。
   */
  renderText?: (text: string) => string
}

/** 渲染器本身（`createA2ui()` 的返回值），`provideA2ui()` 会一并注入。 */
export interface A2uiRendererLike {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  process(messages: unknown, options?: unknown): void
}

/** 由 `provideA2ui()` 提供。 */
export const A2UI_CONTEXT = new InjectionToken<A2uiContext>("A2UI_CONTEXT")

/** 渲染器实例；宿主想在没有 `createA2ui()` 变量时拿回它。 */
export const A2UI_RENDERER = new InjectionToken<A2uiRendererLike>("A2UI_RENDERER")

/**
 * 递归深度：`ComponentHost` 每下钻一层 +1，用来兜住畸形数据。
 * 默认 0（根节点），由 `A2uiDepthInjectors` 在动态创建组件时提供下一层。
 */
export const A2UI_DEPTH = new InjectionToken<number>("A2UI_DEPTH")

export function injectA2uiContext(): A2uiContext {
  const context = inject(A2UI_CONTEXT, { optional: true })
  if (!context) {
    throw new A2uiRenderError(
      "NO_CONTEXT",
      "A2UI 组件必须渲染在 provideA2ui(...) 提供的注入器之下（bootstrapApplication 的 providers 或 TestBed 的 providers）。",
    )
  }
  return context
}

/** 当前递归深度；没有提供时是 0。 */
export function injectA2uiDepth(): number {
  return inject(A2UI_DEPTH, { optional: true }) ?? 0
}

/** 把 `{ store, registry }` 交给子树；`provideA2ui()` 内部用它。 */
export function provideA2uiContext(context: A2uiContext, renderer?: A2uiRendererLike): Provider[] {
  const providers: Provider[] = [{ provide: A2UI_CONTEXT, useValue: context }]
  if (renderer) providers.push({ provide: A2UI_RENDERER, useValue: renderer })
  return providers
}

/** `provideA2uiContext()` 的 EnvironmentProviders 包装。 */
export function provideA2uiEnvironment(context: A2uiContext, renderer?: A2uiRendererLike): EnvironmentProviders {
  return makeEnvironmentProviders(provideA2uiContext(context, renderer))
}
