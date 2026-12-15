import { createApp, type App, type VNodeChild } from "vue"
import {
  A2uiSurfaceStore,
  ComponentRegistry,
  defineA2uiComponent,
  type A2uiComponentDefinition,
  type A2uiHostHooks,
  type A2uiProcessOptions,
  type A2uiSurfaceStoreOptions,
} from "@ui-sdk-a2ui/core"
import A2uiSurface from "./A2uiSurface.vue"
import ComponentHost from "./ComponentHost.vue"
import { builtinComponents } from "./components/index"
import { A2UI_CONTEXT, type A2uiContext } from "./context"

export interface CreateA2uiOptions extends A2uiSurfaceStoreOptions, A2uiHostHooks<VNodeChild> {
  /** 追加自定义 catalog 组件；内置组件先注册，同名会被覆盖。 */
  components?: readonly A2uiComponentDefinition[]
  /** 复用一份注册表（微前端 / 多 app 共享时用）。传了就不再合并 `components`。 */
  registry?: ComponentRegistry
}

export interface A2uiRenderer {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  /** Vue 插件入口：`app.use(a2ui)`。 */
  install(app: App): void
  /** 不用 Vue 插件时的等价写法：直接投递消息。 */
  process(messages: unknown, options?: A2uiProcessOptions): void
  /** 等批次里的 `callRendererFunction` 跑完（回执照样走 `onOutbound`）。 */
  processAsync(messages: unknown, options?: A2uiProcessOptions): Promise<void>
  /** 非 Vue app（微前端、纯 JS 页面）手动挂一个 surface，返回卸载函数。 */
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

  return {
    store,
    registry,
    install(app: App) {
      app.provide(A2UI_CONTEXT, context)
      app.component("A2uiSurface", A2uiSurface)
      app.component("A2uiComponent", ComponentHost)
    },
    process(messages: unknown, options?: A2uiProcessOptions) {
      store.process(messages, options)
    },
    processAsync(messages: unknown, options?: A2uiProcessOptions) {
      return store.processAsync(messages, options)
    },
    mount(surfaceId: string, el: Element | string) {
      const app = createApp(A2uiSurface, { surfaceId })
      app.provide(A2UI_CONTEXT, context)
      app.mount(el)
      return () => app.unmount()
    },
  }
}

export { A2uiSurface, ComponentHost, defineA2uiComponent }
