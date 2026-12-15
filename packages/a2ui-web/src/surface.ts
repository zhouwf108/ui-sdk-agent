import type { A2uiAction, A2uiSurfaceStore, ComponentNode, ComponentRegistry } from "@ui-sdk-a2ui/core"
import { A2uiRenderError } from "@ui-sdk-a2ui/core"
import { ComponentHost } from "./ComponentHost"
import type { A2uiWebHostHooks } from "./types"

export interface A2uiSurfaceOptions {
  surfaceId: string
  store: A2uiSurfaceStore
  registry: ComponentRegistry
  /** 任意组件派发的 action；只要 `surfaceId` 匹配就回调。 */
  onAction?: (action: A2uiAction) => void
  /** surface 还没有根节点时显示的内容（Vue 版的 `#placeholder` 插槽）。 */
  placeholder?: Node | string
  /** 宿主渲染钩子，透传到每个节点的 `ctx.host`。 */
  host?: A2uiWebHostHooks
}

/** `mount()` / `createSurface()` 返回的元素：带上真正会清理 DOM、effect 与监听的 `destroy()`。 */
export interface A2uiSurfaceHostElement extends HTMLDivElement {
  destroy(): void
}

/**
 * 一个 surface 的外壳：订阅根节点，并把 action 冒泡给宿主。
 *
 * 对应 React 适配器的 `<A2uiSurface>` 组件。DOM 里它就是一个真实的
 * `div[data-a2ui-surface][data-surface-id]`，可以自己插进任何文档位置；
 * 卸载时调 `destroy()`（或 `mount()` 返回的函数）把订阅、effect、事件监听全部清掉。
 */
export class A2uiSurface {
  readonly element: A2uiSurfaceHostElement

  private readonly store: A2uiSurfaceStore
  private readonly registry: ComponentRegistry
  private readonly surfaceId: string
  private readonly placeholder: Node | string | undefined
  private readonly hooks: A2uiWebHostHooks
  private readonly stopSurface: () => void
  private readonly stopActions: () => void
  private host: ComponentHost | null = null
  private root: ComponentNode | undefined
  private destroyed = false

  constructor({ surfaceId, store, registry, onAction, placeholder, host }: A2uiSurfaceOptions) {
    this.store = store
    this.registry = registry
    this.surfaceId = surfaceId
    this.placeholder = placeholder
    this.hooks = host ?? {}

    const element = document.createElement("div") as A2uiSurfaceHostElement
    element.setAttribute("data-a2ui-surface", "")
    element.setAttribute("data-surface-id", surfaceId)
    Object.defineProperty(element, "destroy", {
      value: () => this.destroy(),
      configurable: true,
      enumerable: false,
    })
    this.element = element

    this.stopSurface = store.subscribeSurface(surfaceId, () => this.render())
    this.stopActions = onAction
      ? store.subscribeActions((action) => {
          if (action.surfaceId === surfaceId) onAction(action)
        })
      : () => undefined

    this.render()
  }

  /** 插进宿主元素；返回自身，便于链式调用。 */
  mount(target: Element | string): this {
    const resolved = typeof target === "string" ? document.querySelector(target) : target
    if (!resolved) {
      throw new A2uiRenderError("RENDER_ERROR", `a2ui.mount: 找不到挂载目标 ${String(target)}`, {
        surfaceId: this.surfaceId,
      })
    }
    resolved.append(this.element)
    // 连上文档后再跑一次：日期段、表单这类部件在连接时才最终成型。
    this.host?.refresh()
    return this
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.stopSurface()
    this.stopActions()
    this.host?.destroy()
    this.host = null
    this.element.remove()
  }

  private render(): void {
    if (this.destroyed) return
    const root = this.store.getRoot(this.surfaceId)
    // 根节点对象没换：dataModel 的变化由各节点自己的 effect 推送，这里不重建整棵树。
    if (root === this.root) return
    this.root = root

    this.host?.destroy()
    this.host = null
    this.element.replaceChildren()

    if (!root) {
      this.renderPlaceholder()
      return
    }

    this.host = new ComponentHost({ node: root, registry: this.registry, host: this.hooks })
    this.element.append(this.host.element)
    if (this.element.isConnected) this.host.refresh()
  }

  private renderPlaceholder(): void {
    if (this.placeholder === undefined) return
    if (typeof this.placeholder === "string") {
      this.element.textContent = this.placeholder
      return
    }
    this.element.append(this.placeholder)
  }
}
