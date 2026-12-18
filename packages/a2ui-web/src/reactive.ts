import {
  accessibilityOf,
  ariaAttributesOf,
  childNodeOf,
  childNodesOf,
  effect,
  getValue,
  peekValue,
  readNodeProps,
  revealOf,
  validationOf,
} from "@ui-sdk-a2ui/core"
import type {
  A2uiAccessibility,
  A2uiProps,
  A2uiPropValue,
  A2uiValidationResult,
  ComponentNode,
  ResolvedNodeProps,
} from "@ui-sdk-a2ui/core"
import type { A2uiComponentContext, A2uiStyle, A2uiWebHostHooks } from "./types"

function snapshotOf(node: ComponentNode): ResolvedNodeProps {
  return readNodeProps(peekValue(node.props))
}

/**
 * 子节点的宿主：`ComponentHost` 实现它。
 *
 * 放在这里而不是从 `ComponentHost.ts` import，是为了让 reactive ↔ host 不成环：
 * 节点运行时只知道自己能创建/刷新/销毁一个子宿主。
 */
export interface NodeHost {
  readonly element: Element
  /** 属性变了以后重跑自己的更新函数（不递归）。 */
  refresh(): void
  destroy(): void
}

export type NodeHostFactory = (node: ComponentNode, depth: number) => NodeHost

interface RenderedChild {
  key: string
  host: NodeHost
}

/** 渲染键：同一位置、同一类型、同一状态的节点复用同一个 DOM 子树。 */
function keyOf(node: ComponentNode): string {
  return `${node.instanceId}\u0000${node.type}\u0000${node.state}`
}

/**
 * 一组按顺序排列的子节点。
 *
 * 只做一层 diff：`instanceId` + 类型 + 状态都没变的节点原样保留（它的属性订阅还在），
 * 其余的重建。父节点属性变化 → 这里的结构比较 → 只有真的换了子节点才动 DOM，
 * 因此「一个节点变化只更新该节点」在列表这一层也成立。
 */
class ChildList {
  private entries: RenderedChild[] = []
  private readonly factory: NodeHostFactory

  constructor(factory: NodeHostFactory) {
    this.factory = factory
  }

  render(container: Element, nodes: readonly ComponentNode[], depth: number): void {
    const available = new Map<string, NodeHost[]>()
    for (const entry of this.entries) {
      const bucket = available.get(entry.key)
      if (bucket) bucket.push(entry.host)
      else available.set(entry.key, [entry.host])
    }

    const next: RenderedChild[] = []
    const reused = new Set<NodeHost>()
    for (const node of nodes) {
      const key = keyOf(node)
      const host = available.get(key)?.shift()
      if (host) {
        reused.add(host)
        next.push({ key, host })
        continue
      }
      next.push({ key, host: this.factory(node, depth) })
    }

    // 没被复用的：销毁 effect / 监听，再从 DOM 里摘掉。
    for (const bucket of available.values()) {
      for (const host of bucket) {
        host.destroy()
        host.element.remove()
      }
    }

    // 容器只装这组子节点，按顺序 append 就能同时完成排序与插入。
    for (const entry of next) {
      const inserted = entry.host.element.parentNode !== container
      container.append(entry.host.element)
      // 新插入的子树在构造时已经渲染过一次；连上文档后再跑一次，
      // 让依赖「已连接」的部件（表单、日期段）拿到最终值。
      if (inserted && container.isConnected) entry.host.refresh()
    }

    this.entries = next
  }

  clear(): void {
    for (const entry of this.entries) {
      entry.host.destroy()
      entry.host.element.remove()
    }
    this.entries = []
  }
}

/**
 * 一个节点的运行时。
 *
 * 一个节点 → 一个 `NodeRuntime` → 一次 `node.props` 订阅。
 * 组件在自己的 `watch(update)` 里整块重算自己那一段 DOM；
 * 兄弟节点、父节点都不会因此重绘。
 *
 * 与 React 适配器的 `useA2uiNode()` 是同一层语义：`values` / `attrs` / `weightStyle` /
 * `children()` / `set()` / 校验视图逐项对应，只是没有 hook —— 生命周期由 `start()` 和
 * `destroy()` 显式管理。
 */
export class NodeRuntime implements A2uiComponentContext {
  readonly node: ComponentNode
  readonly depth: number
  readonly host: A2uiWebHostHooks

  private readonly factory: NodeHostFactory
  private readonly updates: ((view: A2uiComponentContext) => void)[] = []
  private readonly disposers: (() => void)[] = []
  private readonly lists = new Map<string, ChildList>()
  private props: ResolvedNodeProps
  private stop: (() => void) | undefined
  private destroyed = false
  /** 用户是否写过值：没写过就先不显示校验提示（协议没有 touched，这是渲染器决策）。 */
  private touchedFlag = false

  constructor(node: ComponentNode, depth: number, factory: NodeHostFactory, host: A2uiWebHostHooks = {}) {
    this.node = node
    this.depth = depth
    this.factory = factory
    this.host = host
    this.props = snapshotOf(node)
  }

  get values(): A2uiProps {
    return this.props.values
  }

  get dataAttrs(): Record<string, string> {
    return { "data-a2ui-component": this.node.type, "data-a2ui-state": this.node.state }
  }

  get ariaAttrs(): Record<string, string> {
    return ariaAttributesOf(this.props.values)
  }

  get attrs(): Record<string, string> {
    return { ...this.dataAttrs, ...this.ariaAttrs }
  }

  get weightStyle(): A2uiStyle | undefined {
    const weight = this.props.values.weight
    return typeof weight === "number" && Number.isFinite(weight) ? { flexGrow: weight } : undefined
  }

  get accessibility(): A2uiAccessibility {
    return accessibilityOf(this.props.values)
  }

  get valid(): boolean {
    return validationOf(this.props.values).valid
  }

  get errors(): string[] {
    return validationOf(this.props.values).errors
  }

  get results(): A2uiValidationResult[] {
    return validationOf(this.props.values).results
  }

  get touched(): boolean {
    return this.touchedFlag
  }

  get invalid(): true | undefined {
    return revealOf(validationOf(this.props.values), this.touchedFlag, this.props.values.value).invalid
  }

  get message(): string | undefined {
    return revealOf(validationOf(this.props.values), this.touchedFlag, this.props.values.value).message
  }

  children(key = "children"): ComponentNode[] {
    return childNodesOf(this.props.values[key])
  }

  child(key = "child"): ComponentNode | undefined {
    return childNodeOf(this.props.values[key])
  }

  set(key: string, value: A2uiPropValue): boolean {
    const setter = this.props.setters[key]
    if (!setter) return false
    this.touchedFlag = true
    setter(value)
    return true
  }

  /**
   * 订阅 `node.props`。
   *
   * Preact signals 的 `effect` 创建时就跑一次，所以这里会把当前快照先推给组件。
   * 订阅只覆盖**本节点自己的属性**：子节点的变化各有各的 effect。
   */
  start(): void {
    if (this.destroyed || this.stop) return
    this.stop = effect(() => {
      getValue(this.node.props)
      this.props = readNodeProps(peekValue(this.node.props))
      this.refresh()
    })
  }

  watch(update: (view: A2uiComponentContext) => void): void {
    if (this.destroyed) return
    this.updates.push(update)
    update(this)
  }

  cleanup(dispose: () => void): void {
    if (this.destroyed) {
      dispose()
      return
    }
    this.disposers.push(dispose)
  }

  renderChildren(container: Element, key = "children"): void {
    this.listFor(key).render(container, this.children(key), this.depth + 1)
  }

  renderChild(container: Element, key = "child"): void {
    const node = this.child(key)
    this.listFor(key).render(container, node ? [node] : [], this.depth + 1)
  }

  renderNode(container: Element, node: ComponentNode | undefined, key = "child"): void {
    this.listFor(key).render(container, node ? [node] : [], this.depth + 1)
  }

  /** 重跑自己的更新函数；子节点不跟着重建（它们的属性订阅还在）。 */
  refresh(): void {
    if (this.destroyed) return
    for (const update of [...this.updates]) update(this)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.stop?.()
    this.stop = undefined
    for (const list of this.lists.values()) list.clear()
    this.lists.clear()
    for (const dispose of this.disposers.reverse()) {
      try {
        dispose()
      } catch {
        // 卸载期间的清理失败不该挡住其余节点的清理。
      }
    }
    this.disposers.length = 0
    this.updates.length = 0
  }

  private listFor(key: string): ChildList {
    let list = this.lists.get(key)
    if (!list) {
      list = new ChildList(this.factory)
      this.lists.set(key, list)
    }
    return list
  }
}
