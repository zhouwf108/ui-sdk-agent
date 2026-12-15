import { MAX_RENDER_DEPTH } from "@ui-sdk-a2ui/core"
import type { ComponentNode, ComponentRegistry } from "@ui-sdk-a2ui/core"
import { NodeRuntime } from "./reactive"
import type { NodeHost } from "./reactive"
import type { A2uiComponentRenderer, A2uiWebHostHooks } from "./types"

export interface ComponentHostOptions {
  /** 要渲染的节点。 */
  node: ComponentNode
  /** 组件名 → 渲染函数；由 `createA2ui()` 建好。 */
  registry: ComponentRegistry
  /** 递归深度，surface 根节点为 0。 */
  depth?: number
  /** 宿主渲染钩子：逐层透传，挂到每个节点的 `ctx.host` 上。 */
  host?: A2uiWebHostHooks
}

/**
 * 递归下钻的唯一入口：按节点状态决定渲染、跳过还是占位。
 *
 * 注册表里没有的名字按 `unknown-type` 处理：不渲染，但保留占位，
 * 不会让兄弟节点一起失败 —— 自定义 catalog 的组件尚未注册时就是这种情况。
 *
 * 与 React 适配器的 `ComponentHost` 一一对应，区别是它返回的是**已经建好的 DOM**
 * 而不是待提交的元素树：构造函数里就完成了渲染与订阅，`element` 可直接插进文档。
 * 调用方负责在卸载时调 `destroy()`（`A2uiSurface` / `mount()` 已经代劳）。
 */
export class ComponentHost implements NodeHost {
  readonly element: Element

  private readonly runtime: NodeRuntime | null

  constructor({ node, registry, depth = 0, host }: ComponentHostOptions) {
    const factory = (child: ComponentNode, childDepth: number): NodeHost =>
      new ComponentHost({ node: child, registry, depth: childDepth, host })
    const rendered = renderNode(node, registry, depth, factory, host)
    this.element = rendered.element
    this.runtime = rendered.runtime
  }

  refresh(): void {
    this.runtime?.refresh()
  }

  destroy(): void {
    this.runtime?.destroy()
  }
}

interface RenderedNode {
  element: Element
  runtime: NodeRuntime | null
}

function renderNode(
  node: ComponentNode,
  registry: ComponentRegistry,
  depth: number,
  factory: (node: ComponentNode, depth: number) => NodeHost,
  host: A2uiWebHostHooks | undefined,
): RenderedNode {
  if (node.state === "unknown-type") return { element: unknownPlaceholder(node), runtime: null }
  // pending / cyclic / 超深：保持占位，不打断兄弟节点
  if (depth >= MAX_RENDER_DEPTH) return { element: placeholder("data-a2ui-too-deep"), runtime: null }

  const definition = node.state === "resolved" ? registry.get(node.type) : undefined
  if (!definition) return { element: placeholder("data-a2ui-placeholder", node.state), runtime: null }

  const runtime = new NodeRuntime(node, depth, factory, host)
  const render = definition.component as A2uiComponentRenderer
  let element: Element
  try {
    element = render(runtime)
  } catch (error) {
    runtime.destroy()
    throw error
  }
  runtime.start()
  return { element, runtime }
}

/** 未注册的组件名：占位但不渲染内容。 */
function unknownPlaceholder(node: ComponentNode): Element {
  const span = document.createElement("span")
  span.setAttribute("data-a2ui-unknown", "")
  span.setAttribute("data-a2ui-type", node.type)
  span.setAttribute("hidden", "")
  return span
}

function placeholder(attribute: string, state?: string): Element {
  const span = document.createElement("span")
  span.setAttribute(attribute, "")
  if (state) span.setAttribute("data-a2ui-state", state)
  span.setAttribute("hidden", "")
  return span
}
