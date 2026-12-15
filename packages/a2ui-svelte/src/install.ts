import { mount as mountComponent, unmount } from "svelte"
import type { Snippet } from "svelte"
import {
  A2uiRenderError,
  A2uiSurfaceStore,
  ComponentRegistry,
  defineA2uiComponent,
  type A2uiComponentDefinition,
  type A2uiMediaFallbackState,
  type A2uiProcessOptions,
  type A2uiSurfaceStoreOptions,
} from "@ui-sdk-a2ui/core"
import A2uiProvider from "./A2uiProvider.svelte"
import A2uiStandalone from "./A2uiStandalone.svelte"
import A2uiSurface from "./A2uiSurface.svelte"
import ComponentHost from "./ComponentHost.svelte"
import { builtinComponents } from "./components/index"

export interface CreateA2uiOptions extends A2uiSurfaceStoreOptions {
  /** 追加自定义 catalog 组件；内置组件先注册，同名会被覆盖。 */
  components?: readonly A2uiComponentDefinition[]
  /** 复用一份注册表（微前端 / 多 app 共享时用）。传了就不再合并 `components`。 */
  registry?: ComponentRegistry
  /** 文本渲染钩子；`mount()` 与 `<A2uiProvider>` 用同一份。 */
  renderText?: Snippet<[string]>
  /** 媒体兜底钩子；`mount()` 与 `<A2uiProvider>` 用同一份。 */
  renderMediaFallback?: Snippet<[A2uiMediaFallbackState]>
}

export interface A2uiRenderer {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  /** 传输层拿到什么就投什么。 */
  process(messages: unknown, options?: A2uiProcessOptions): void
  /** 等批次里的 `callRendererFunction` 跑完（回执照样走 `onOutbound`）。 */
  processAsync(messages: unknown, options?: A2uiProcessOptions): Promise<void>
  /** 非 Svelte 树（微前端、纯 JS 页面）手动挂一个 surface，返回卸载函数。 */
  mount(surfaceId: string, el: Element | string): () => void
}

/**
 * 创建 A2UI 渲染器。
 *
 * 只做渲染：不生成 UI JSON、不建立传输、不注入样式。
 * 所有可编辑值都从 dataModel 读、经 `set(path, value)` 写回，
 * 因此 agent 的 `updateDataModel` 会直接反映到界面上。
 *
 * Svelte 没有 `app.use`：把 `store` / `registry` 交给 `<A2uiProvider>`
 * 即可让整棵子树拿到渲染器（见 README 的接入示例）。
 */
export function createA2ui(options: CreateA2uiOptions = {}): A2uiRenderer {
  const store = new A2uiSurfaceStore(options)
  const registry = options.registry ?? new ComponentRegistry(builtinComponents)

  if (!options.registry && options.components?.length) {
    registry.registerAll(options.components)
  }

  return {
    store,
    registry,
    process(messages: unknown, options?: A2uiProcessOptions) {
      store.process(messages, options)
    },
    processAsync(messages: unknown, options?: A2uiProcessOptions) {
      return store.processAsync(messages, options)
    },
    mount(surfaceId: string, el: Element | string) {
      const target =
        typeof el === "string"
          ? typeof document === "undefined"
            ? null
            : document.querySelector(el)
          : el
      if (!target) {
        throw new A2uiRenderError("RENDER_ERROR", `a2ui.mount: 找不到挂载目标 ${String(el)}`, { surfaceId })
      }
      const app = mountComponent(A2uiStandalone, {
        target,
        props: {
          store,
          registry,
          surfaceId,
          renderText: options.renderText,
          renderMediaFallback: options.renderMediaFallback,
        },
      })
      return () => {
        unmount(app)
      }
    },
  }
}

export { A2uiProvider, A2uiSurface, ComponentHost, defineA2uiComponent }
