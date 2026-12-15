import {
  A2uiRenderError,
  A2uiSurfaceStore,
  ComponentRegistry,
  defineA2uiComponent,
} from "@ui-sdk-a2ui/core"
import type {
  A2uiComponentDefinition,
  A2uiProcessOptions,
  A2uiSurfaceStoreOptions,
} from "@ui-sdk-a2ui/core"
import { A2uiSurface } from "./surface"
import type { A2uiSurfaceHostElement } from "./surface"
import { ComponentHost } from "./ComponentHost"
import type { A2uiWebHostHooks } from "./types"
import { builtinComponents } from "./components/index"

export interface CreateA2uiOptions extends A2uiSurfaceStoreOptions {
  /** 追加自定义 catalog 组件；内置组件先注册，同名会被覆盖。 */
  components?: readonly A2uiComponentDefinition[]
  /** 复用一份注册表（微前端 / 多 app 共享时用）。传了就不再合并 `components`。 */
  registry?: ComponentRegistry
  /**
   * 宿主渲染钩子：`renderText`（典型是 Markdown）与 `renderMediaFallback`。
   *
   * 不是协议的一部分，agent 看不到；一次配置，所有 surface 生效。
   */
  host?: A2uiWebHostHooks
}

export interface A2uiRenderer {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  /** 本次创建时配置的宿主钩子；`defineSurfaceElement()` 注册的元素共用它。 */
  readonly host: A2uiWebHostHooks
  /** 传输层拿到什么就投什么。 */
  process(messages: unknown, options?: A2uiProcessOptions): void
  /** 等批次里的 `callRendererFunction` 跑完（回执照样走 `onOutbound`）。 */
  processAsync(messages: unknown, options?: A2uiProcessOptions): Promise<void>
  /** 往任意元素里挂一个 surface，返回真正会清理 DOM、effect 与监听的卸载函数。 */
  mount(surfaceId: string, el: Element | string): () => void
  /**
   * 建一个可以自行插入文档的 `div[data-a2ui-surface]`。
   *
   * 元素上带 `destroy()`；只是把它从 DOM 摘掉不会释放订阅，卸载时请调用它。
   */
  createSurface(surfaceId: string): A2uiSurfaceHostElement
  /**
   * 注册一个真实自定义元素，供「纯 HTML 页面」使用。
   *
   * ```html
   * <a2ui-surface surface-id="checkout"></a2ui-surface>
   * ```
   *
   * 元素读 `surface-id` 属性（或 `surfaceId` property）；默认用本次 `createA2ui()`
   * 的 store / registry，也可以用 `renderer` property 换成另一个渲染器。
   * 同一个 tag 注册两次会抛 `A2uiRenderError`。
   */
  defineSurfaceElement(tag?: string): typeof A2uiSurfaceElement
}

/** 自定义元素需要的两个东西；`A2uiRenderer` 天然满足。 */
export interface A2uiSurfaceElementRenderer {
  readonly store: A2uiSurfaceStore
  readonly registry: ComponentRegistry
  /** 宿主渲染钩子；自定义元素的 surface 与 `createA2ui()` 用同一份。 */
  readonly host?: A2uiWebHostHooks
}

const SURFACE_ID_ATTRIBUTE = "surface-id"

/**
 * 一个 surface 的自定义元素（`<a2ui-surface>`）。
 *
 * 可以用 `createA2ui().defineSurfaceElement()` 注册，也可以继承它自己定义 tag。
 * 元素内部挂的是与 `mount()` 相同的 `div[data-a2ui-surface]`。
 */
export class A2uiSurfaceElement extends HTMLElement {
  static get observedAttributes(): string[] {
    return [SURFACE_ID_ATTRIBUTE]
  }

  private surface: A2uiSurface | null = null
  private rendererOverride: A2uiSurfaceElementRenderer | null = null

  /** 由 `defineA2uiSurfaceElement()` 绑定的默认渲染器。 */
  protected get defaultRenderer(): A2uiSurfaceElementRenderer | null {
    return null
  }

  /** 渲染器；没显式设置时用注册时绑定的那一个。 */
  get renderer(): A2uiSurfaceElementRenderer | null {
    return this.rendererOverride ?? this.defaultRenderer
  }

  set renderer(renderer: A2uiSurfaceElementRenderer | null) {
    this.rendererOverride = renderer
    if (this.isConnected) this.connect()
  }

  get surfaceId(): string {
    return this.getAttribute(SURFACE_ID_ATTRIBUTE) ?? ""
  }

  set surfaceId(surfaceId: string) {
    this.setAttribute(SURFACE_ID_ATTRIBUTE, surfaceId)
  }

  connectedCallback(): void {
    this.connect()
  }

  disconnectedCallback(): void {
    this.disconnect()
  }

  attributeChangedCallback(name: string, previous: string | null, next: string | null): void {
    if (name === SURFACE_ID_ATTRIBUTE && previous !== next && this.isConnected) this.connect()
  }

  private connect(): void {
    this.disconnect()

    const surfaceId = this.surfaceId
    if (!surfaceId) {
      throw new A2uiRenderError(
        "RENDER_ERROR",
        `<${this.localName}> 缺少 surface-id 属性：写成 <${this.localName} surface-id="main"></${this.localName}>。`,
        { surfaceId },
      )
    }

    const renderer = this.renderer
    if (!renderer) {
      throw new A2uiRenderError(
        "NO_CONTEXT",
        `<${this.localName}> 没有渲染器：用 createA2ui().defineSurfaceElement() 注册，或先设置元素的 renderer 属性。`,
        { surfaceId },
      )
    }

    const surface = new A2uiSurface({
      surfaceId,
      store: renderer.store,
      registry: renderer.registry,
      host: renderer.host,
    })
    surface.mount(this)
    this.surface = surface
  }

  private disconnect(): void {
    this.surface?.destroy()
    this.surface = null
  }
}

/**
 * 注册一个绑定到某个渲染器的 surface 自定义元素。
 *
 * 单独导出，便于宿主在模块入口一次性注册；`createA2ui().defineSurfaceElement()`
 * 就是它的柯里化版本。
 */
export function defineA2uiSurfaceElement(
  tag: string,
  renderer?: A2uiSurfaceElementRenderer,
): typeof A2uiSurfaceElement {
  if (typeof customElements === "undefined") {
    throw new A2uiRenderError(
      "RENDER_ERROR",
      `defineSurfaceElement(${tag}) 只能在浏览器里调用：当前环境没有 customElements。`,
    )
  }

  const existing = customElements.get(tag)
  if (existing) {
    const owner = existing === A2uiSurfaceElement ? "本包或另一个渲染器" : existing.name || "其他库"
    throw new A2uiRenderError(
      "RENDER_ERROR",
      `<${tag}> 已经被注册（${owner}）。同一个 tag 只能注册一次：换一个 tag，或复用已有的元素。`,
    )
  }

  class BoundSurfaceElement extends A2uiSurfaceElement {
    protected override get defaultRenderer(): A2uiSurfaceElementRenderer | null {
      return renderer ?? null
    }
  }

  customElements.define(tag, BoundSurfaceElement)
  return BoundSurfaceElement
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
  const host = options.host ?? {}

  if (!options.registry && options.components?.length) {
    registry.registerAll(options.components)
  }

  const renderer: A2uiRenderer = {
    store,
    registry,
    host,
    process(messages: unknown, processOptions?: A2uiProcessOptions) {
      store.process(messages, processOptions)
    },
    processAsync(messages: unknown, processOptions?: A2uiProcessOptions) {
      return store.processAsync(messages, processOptions)
    },
    mount(surfaceId: string, el: Element | string) {
      const surface = new A2uiSurface({ surfaceId, store, registry, host })
      surface.mount(el)
      return () => surface.destroy()
    },
    createSurface(surfaceId: string) {
      return new A2uiSurface({ surfaceId, store, registry, host }).element
    },
    defineSurfaceElement(tag = "a2ui-surface") {
      return defineA2uiSurfaceElement(tag, renderer)
    },
  }

  return renderer
}

export { A2uiSurface, ComponentHost, defineA2uiComponent }
