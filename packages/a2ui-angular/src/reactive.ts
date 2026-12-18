import { computed, effect, signal, untracked, type Signal } from "@angular/core"
import {
  accessibilityOf,
  ariaAttributesOf,
  childNodeOf,
  childNodesOf,
  effect as watchProps,
  getValue,
  peekValue,
  readNodeProps,
  revealOf,
  validationOf,
} from "@ui-sdk-a2ui/core"
import type {
  A2uiAccessibility,
  A2uiAction,
  A2uiProps,
  A2uiPropValue,
  A2uiValidationResult,
  ComponentNode,
  ResolvedNodeProps,
} from "@ui-sdk-a2ui/core"
import { injectA2uiContext } from "./context"

const EMPTY_PROPS: ResolvedNodeProps = { values: {}, setters: {} }

export interface A2uiNodeView {
  /** 已解包的属性快照；随 dataModel 变化自动更新。 */
  values: Signal<A2uiProps>
  /** 可直接透传到部件根元素的 ARIA / data 属性。 */
  attrs: Signal<Record<string, string>>
  /** `attrs` 里的 `data-a2ui-*`：留在组件根节点上，用于测试与宿主选样式。 */
  dataAttrs: Signal<Record<string, string>>
  /** `attrs` 里的 `aria-*`：表单组件要挂到真正的控件上，而不是外层容器。 */
  ariaAttrs: Signal<Record<string, string>>
  /** A2UI `weight` → flex-grow；没有 weight 时为 `null`。 */
  weight: Signal<number | null>
  /** `weight` 的 React 形态（`{ flexGrow }`），方便从 react 版迁过来的自定义组件。 */
  weightStyle: Signal<{ flexGrow: number } | undefined>
  /** 默认子节点列表（`children`）。 */
  children: Signal<ComponentNode[]>
  /** 默认单子节点（`child`）。 */
  child: Signal<ComponentNode | undefined>
  /** 任意键的子节点列表，例如 Tabs 的 `tabs[]` 需要自己展开。 */
  childrenOf(key: string): ComponentNode[]
  /** 任意键的单子节点，例如 Modal 的 `trigger` / `content`。 */
  childOf(key: string): ComponentNode | undefined
  /** 写回 dataModel；字面量属性返回 `false`，不会静默生效。 */
  set(key: string, value: A2uiPropValue): boolean
  accessibility: Signal<A2uiAccessibility>
  /** `@checks` 的原始结果，未经「该不该显示」过滤。 */
  valid: Signal<boolean>
  errors: Signal<string[]>
  results: Signal<A2uiValidationResult[]>
  /** 用户是否在这个节点上写过值：字段组件据此决定校验提示的时机。 */
  touched: Signal<boolean>
  /** 此刻该显示的 invalid；没到该提示的时候是 `undefined`。 */
  invalid: Signal<true | undefined>
  /** 此刻该显示的第一条错误文案。 */
  message: Signal<string | undefined>
}

/**
 * 把一个 `ComponentNode` 桥接成 Angular 可渲染的视图。
 *
 * web_core 用的是 Preact signals，Angular 看不见它；这里用一次 `effect()` 订阅
 * `node.props`，把变化记进一个版本号，其余全部走 `computed()`。
 * 只订阅当前节点，不做深代理 —— 上千节点的 surface 也不会把整棵树变成响应式对象。
 *
 * 首帧不需要 effect：`computed` 直接读一次 `peekValue(node.props)`，
 * 因此 SSR 与首次客户端渲染都能拿到真实属性，不会先渲染一层空壳再补内容。
 */
export function useA2uiNode(node: Signal<ComponentNode | undefined>): A2uiNodeView {
  /** props 的版本号：web_core 的 signal 变了就 +1，`computed` 跟着重算。 */
  const version = signal(0)

  effect((onCleanup) => {
    const target = node()
    if (!target) return
    // 订阅当前节点的 props；node 换人（updateComponents）时重新订阅。
    const stop = watchProps(() => {
      getValue(target.props)
      version.update((count) => count + 1)
    })
    onCleanup(stop)
  })

  const resolved = computed<ResolvedNodeProps>(() => {
    version()
    const target = node()
    return target ? readNodeProps(peekValue(target.props)) : EMPTY_PROPS
  })

  const values = computed(() => resolved().values)
  const dataAttrs = computed<Record<string, string>>(() => {
    const target = node()
    if (!target) return {}
    const attrs: Record<string, string> = {
      "data-a2ui-component": target.type,
      "data-a2ui-state": target.state,
    }
    return attrs
  })
  const ariaAttrs = computed(() => ariaAttributesOf(values()))
  const attrs = computed(() => ({ ...dataAttrs(), ...ariaAttrs() }))
  const weight = computed(() => {
    const value = values().weight
    return typeof value === "number" && Number.isFinite(value) ? value : null
  })

  const validation = computed(() => validationOf(values()))
  /** 用户是否写过值：没写过就先不显示校验提示（协议没有 touched，这是渲染器决策）。 */
  const touched = signal(false)
  const reveal = computed(() => revealOf(validation(), touched(), values().value))

  return {
    values,
    attrs,
    dataAttrs,
    ariaAttrs,
    weight,
    weightStyle: computed(() => {
      const grow = weight()
      return grow === null ? undefined : { flexGrow: grow }
    }),
    children: computed(() => childNodesOf(values().children)),
    child: computed(() => childNodeOf(values().child)),
    childrenOf: (key) => childNodesOf(values()[key]),
    childOf: (key) => childNodeOf(values()[key]),
    set: (key, value) => {
      const setter = untracked(resolved).setters[key]
      if (!setter) return false
      touched.set(true)
      setter(value)
      return true
    },
    accessibility: computed(() => accessibilityOf(values())),
    valid: computed(() => validation().valid),
    errors: computed(() => validation().errors),
    results: computed(() => validation().results),
    touched,
    invalid: computed(() => reveal().invalid),
    message: computed(() => reveal().message),
  }
}

/**
 * 订阅一个 surface 的根节点。
 *
 * `store.getRoot()` 是同步读，所以第一家算时先取一次，再订阅后续替换；
 * `deleteSurface` 之后根节点变 `undefined`，`<a2ui-surface>` 随之清空。
 */
export function useSurfaceRoot(surfaceId: Signal<string>): Signal<ComponentNode | undefined> {
  const { store } = injectA2uiContext()
  const version = signal(0)

  effect((onCleanup) => {
    const id = surfaceId()
    const stop = store.subscribeSurface(id, () => version.update((count) => count + 1))
    onCleanup(stop)
  })

  return computed(() => {
    version()
    const id = surfaceId()
    return id ? store.getRoot(id) : undefined
  })
}

/**
 * surface 的 action 流。
 *
 * 协议里的 Button action 不经过 Angular 事件树（它由 dataModel 求值产生），
 * 所以订阅 store 的 action 流再交给宿主。
 */
export function useSurfaceActions(
  surfaceId: Signal<string>,
  handler: (action: A2uiAction) => void,
): void {
  const { store } = injectA2uiContext()
  effect((onCleanup) => {
    const id = surfaceId()
    const stop = store.subscribeActions((action) => {
      if (action.surfaceId === id) handler(action)
    })
    onCleanup(stop)
  })
}
