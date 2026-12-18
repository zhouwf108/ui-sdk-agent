import type {
  A2uiAccessibility,
  A2uiHostHooks,
  A2uiProps,
  A2uiPropValue,
  A2uiValidationResult,
  ComponentNode,
} from "@ui-sdk-a2ui/core"

/** 内联样式：和 React 适配器的 `CSSProperties` 对应，但只放 CSS 属性字符串。 */
export type A2uiStyle = Record<string, string | number>

/**
 * 宿主钩子的返回值：DOM 节点或纯文本。
 *
 * `null` 表示这一态不接管（文本不显示 / 这一态交回原生媒体元素）。
 */
export type A2uiWebRender = Node | string | null

/** 本适配器的宿主钩子：`renderText` / `renderMediaFallback` 都返回 DOM 节点。 */
export type A2uiWebHostHooks = A2uiHostHooks<A2uiWebRender>

/**
 * 渲染函数收到的唯一参数。
 *
 * 与 React 适配器的 `A2uiNodeProps` 是同一层语义：组件只认节点，所有状态从
 * dataModel 读、经 `set()` 写回。区别是这里没有组件生命周期 —— 渲染函数**同步**
 * 创建并返回一个已有的 DOM 元素，再用 `watch()` 注册这个元素的重绘。
 *
 * 写自定义组件的形状：
 *
 * ```ts
 * const A2uiBadge = (ctx: A2uiComponentContext): Element => {
 *   const el = document.createElement("span")
 *   ctx.watch((view) => {
 *     applyAttrs(el, view.attrs)
 *     el.textContent = String(view.values.text ?? "")
 *   })
 *   return el
 * }
 * ```
 *
 * `watch()` 的回调注册时立刻跑一次，之后每次 `node.props` 变化再跑一次；
 * 元素挂载到文档后，宿主还会再调一次。上游部件（`ui-input` / `ui-date-input`）
 * 的 property 在连接前后都能写入，所以不必等 DOM 连接才赋值。
 */
export interface A2uiComponentContext {
  /** 当前节点；`instanceId` 在整个 surface 生命周期内稳定。 */
  readonly node: ComponentNode
  /** 递归深度，surface 根节点为 0。 */
  readonly depth: number
  /** 已解包的属性快照；随 dataModel 变化自动更新。 */
  readonly values: A2uiProps
  /** 可直接透传到组件根元素的 ARIA / data 属性。 */
  readonly attrs: Record<string, string>
  /** `attrs` 里的 `data-a2ui-*`：留在组件根节点上，用于测试与宿主选样式。 */
  readonly dataAttrs: Record<string, string>
  /** `attrs` 里的 `aria-*`：表单组件要挂到真正的控件上，而不是外层容器。 */
  readonly ariaAttrs: Record<string, string>
  /**
   * 宿主渲染钩子（`renderText` / `renderMediaFallback`）。
   *
   * 不是协议的一部分：没有配置时是空对象，组件按原生行为渲染。
   */
  readonly host: A2uiWebHostHooks
  /** A2UI `weight` → flex-grow；没有 weight 时为 `undefined`。 */
  readonly weightStyle: A2uiStyle | undefined
  children(key?: string): ComponentNode[]
  child(key?: string): ComponentNode | undefined
  /** 写回 dataModel；字面量属性返回 `false`，不会静默生效。 */
  set(key: string, value: A2uiPropValue): boolean
  readonly accessibility: A2uiAccessibility
  /** `@checks` 的原始结果，未经「该不该显示」过滤。 */
  readonly valid: boolean
  readonly errors: string[]
  readonly results: A2uiValidationResult[]
  /** 用户是否在这个节点上写过值：字段组件据此决定校验提示的时机。 */
  readonly touched: boolean
  /** 此刻该显示的 invalid；没到该提示的时候是 `undefined`。 */
  readonly invalid: true | undefined
  /** 此刻该显示的第一条错误文案。 */
  readonly message: string | undefined
  /** 注册一次重绘；在元素连接后立刻执行一次。 */
  watch(update: (view: A2uiComponentContext) => void): void
  /** 注册卸载回调（事件监听、定时器）。逆序执行。 */
  cleanup(dispose: () => void): void
  /** 把 `key` 指向的子节点列表渲染进 `container`（键控复用，结构变化才重建）。 */
  renderChildren(container: Element, key?: string): void
  /** 把 `key` 指向的单个子节点渲染进 `container`。 */
  renderChild(container: Element, key?: string): void
  /**
   * 把一个明确的子节点渲染进 `container`（`Tabs` 的每个 panel 用这个）。
   * 传 `undefined` 等于清空；`key` 用来标识这一组子节点，跨 panel 不能重复。
   */
  renderNode(container: Element, node: ComponentNode | undefined, key?: string): void
}

/** 注册表里 `component` 存的就是这个函数。 */
export type A2uiComponentRenderer = (ctx: A2uiComponentContext) => Element
