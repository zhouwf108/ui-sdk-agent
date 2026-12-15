import { createRoot } from "react-dom/client"
import type { ComponentType, ReactNode } from "react"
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
import { A2uiContextValue, type A2uiContext } from "./context"

export interface CreateA2uiOptions extends A2uiSurfaceStoreOptions, A2uiHostHooks<ReactNode> {
  /** 追加自定义 catalog 组件；内置组件先注册，同名会被覆盖。 */
  components?: readonly A2uiComponentDefinition[]
  /** 复用一份注册表（微前端 / 多 app 共享时用）。传了就不再合并 `components`。 */
  registry?: ComponentRegistry
}

export interface A2uiRenderer {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  /**
   * React 没有 `app.use`：把渲染器提供给子树。
   *
   * ```tsx
   * const a2ui = createA2ui(...)
   * createRoot(el).render(<a2ui.Provider><A2uiSurface surfaceId="main" /></a2ui.Provider>)
   * ```
   */
  readonly Provider: ComponentType<{ children?: ReactNode }>
  /** 传输层拿到什么就投什么。 */
  process(messages: unknown, options?: A2uiProcessOptions): void
  /** 等批次里的 `callRendererFunction` 跑完（回执照样走 `onOutbound`）。 */
  processAsync(messages: unknown, options?: A2uiProcessOptions): Promise<void>
  /** 非 React 树（微前端、纯 JS 页面）手动挂一个 surface，返回卸载函数。 */
  mount(surfaceId: string, el: Element | string): () => void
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

  const Provider = ({ children }: { children?: ReactNode }) => (
    <A2uiContextValue.Provider value={context}>{children}</A2uiContextValue.Provider>
  )

  return {
    store,
    registry,
    Provider,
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
      const root = createRoot(target)
      root.render(
        <Provider>
          <A2uiSurface surfaceId={surfaceId} />
        </Provider>,
      )
      return () => root.unmount()
    },
  }
}

export { A2uiSurface, ComponentHost, defineA2uiComponent }
