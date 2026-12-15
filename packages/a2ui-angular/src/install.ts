import { createComponent, type EnvironmentProviders, type TemplateRef } from "@angular/core"
import {
  A2uiRenderError,
  A2uiSurfaceStore,
  ComponentRegistry,
  defineA2uiComponent,
  type A2uiComponentDefinition,
  type A2uiHostHooks,
  type A2uiProcessOptions,
  type A2uiSurfaceStoreOptions,
} from "@ui-sdk-a2ui/core"
import { A2uiSurface } from "./A2uiSurface"
import { ComponentHost } from "./ComponentHost"
import { builtinComponents } from "./components/index"
import { provideA2uiEnvironment, type A2uiContext, type A2uiRendererLike } from "./context"

export interface CreateA2uiOptions
  extends A2uiSurfaceStoreOptions,
    A2uiHostHooks<TemplateRef<unknown> | null> {
  /** 追加自定义 catalog 组件；内置组件先注册，同名会被覆盖。 */
  components?: readonly A2uiComponentDefinition[]
  /** 复用一份注册表（微前端 / 多 app 共享时用）。传了就不再合并 `components`。 */
  registry?: ComponentRegistry
}

export interface A2uiRenderer extends A2uiRendererLike {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  /**
   * Angular 没有 `app.use`：把渲染器提供给一个 `EnvironmentInjector`。
   *
   * ```ts
   * bootstrapApplication(App, { providers: [a2ui.provide()] })
   * ```
   *
   * 静态写法更短：`provideA2ui(a2ui)`。
   */
  provide(): EnvironmentProviders
  /** 传输层拿到什么就投什么。 */
  process(messages: unknown, options?: A2uiProcessOptions): void
  /** 等批次里的 `callRendererFunction` 跑完（回执照样走 `onOutbound`）。 */
  processAsync(messages: unknown, options?: A2uiProcessOptions): Promise<void>
  /**
   * 非 Angular 应用（微前端、纯 JS 页面）手动挂一个 surface，返回卸载函数。
   *
   * 会起一个独立的 Angular application，因此需要 `@angular/platform-browser`
   * （任何 Angular 应用都已安装）；它是本包唯一按需加载的依赖。
   */
  mount(surfaceId: string, el: Element | string): () => void
}

function isRenderer(value: A2uiRenderer | CreateA2uiOptions): value is A2uiRenderer {
  return typeof (value as A2uiRenderer).process === "function" && !!(value as A2uiRenderer).store
}

/**
 * 创建 A2UI 渲染器。
 *
 * 只做渲染：不生成 UI JSON、不建立传输、不注入样式。
 * 所有可编辑值都从 dataModel 读、经 `set(path, value)` 写回，
 * 因此 agent 的 `updateDataModel` 会直接反映到界面上。
 */
export function createA2ui(options: CreateA2uiOptions = {}): A2uiRenderer {
  const store = new A2uiSurfaceStore(options)
  const registry = options.registry ?? new ComponentRegistry(builtinComponents)

  if (!options.registry && options.components?.length) {
    registry.registerAll(options.components)
  }

  const context: A2uiContext = {
    store,
    registry,
    renderText: options.renderText,
    renderMediaFallback: options.renderMediaFallback,
  }

  const renderer: A2uiRenderer = {
    store,
    registry,
    provide() {
      return provideA2uiEnvironment(context, renderer)
    },
    process(messages: unknown, options?: A2uiProcessOptions) {
      store.process(messages, options)
    },
    processAsync(messages: unknown, options?: A2uiProcessOptions) {
      return store.processAsync(messages, options)
    },
    mount(surfaceId: string, el: Element | string) {
      const target = typeof el === "string" ? document.querySelector(el) : el
      if (!target) {
        throw new A2uiRenderError("RENDER_ERROR", `a2ui.mount: 找不到挂载目标 ${String(el)}`, { surfaceId })
      }

      let dispose = () => {}
      let disposed = false

      // `@angular/platform-browser` 只在这里用到，动态引入让纯声明式宿主不必加载它。
      void import("@angular/platform-browser").then(async ({ createApplication }) => {
        if (disposed) return
        const app = await createApplication({ providers: [renderer.provide()] })
        const surface = createComponent(A2uiSurface, {
          environmentInjector: app.injector,
          hostElement: target,
        })
        surface.setInput("surfaceId", surfaceId)
        app.attachView(surface.hostView)
        dispose = () => {
          surface.destroy()
          void app.destroy()
        }
        if (disposed) dispose()
      })

      return () => {
        disposed = true
        dispose()
      }
    },
  }

  return renderer
}

/**
 * 把渲染器（或一份 `createA2ui` 选项）交给 Angular 的注入器。
 *
 * ```ts
 * bootstrapApplication(App, { providers: [provideA2ui({ catalogs: [demoCatalog], onAction })] })
 * // 或者复用一份渲染器
 * const a2ui = createA2ui({ ... })
 * bootstrapApplication(App, { providers: [provideA2ui(a2ui)] })
 * ```
 */
export function provideA2ui(rendererOrOptions: A2uiRenderer | CreateA2uiOptions = {}): EnvironmentProviders {
  const renderer = isRenderer(rendererOrOptions) ? rendererOrOptions : createA2ui(rendererOrOptions)
  return renderer.provide()
}

export { A2uiSurface, ComponentHost, defineA2uiComponent }
