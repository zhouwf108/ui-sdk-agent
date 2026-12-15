import {
  InjectionToken,
  inject,
  makeEnvironmentProviders,
  type EnvironmentProviders,
  type Provider,
  type TemplateRef,
} from "@angular/core"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"
import type { A2uiHostHooks, A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"

/**
 * 渲染器给组件树的东西。
 *
 * React 版是 `A2uiContextValue.Provider`，Vue 版是 `app.provide(A2UI_CONTEXT, …)`；
 * Angular 版用 `InjectionToken` + `provideA2ui()`，两种写法都支持
 * （`provideA2ui(a2ui)` 与 `provideA2ui({ catalogs, … })`）。
 */
/**
 * 渲染上下文：store、注册表，以及宿主的两个渲染钩子。
 *
 * 富内容在 Angular 里就是 `TemplateRef`：宿主把模板交给钩子，组件用
 * `ngTemplateOutlet` 渲染。返回 `null` 表示这一态不接管（文本退回插值、
 * 媒体退回原生元素）。
 */
export interface A2uiContext extends A2uiHostHooks<TemplateRef<unknown> | null> {
  store: A2uiSurfaceStore
  registry: ComponentRegistry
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
