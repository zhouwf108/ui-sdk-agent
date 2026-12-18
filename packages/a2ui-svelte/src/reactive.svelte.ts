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
import { getA2uiContext } from "./context"

const EMPTY_PROPS: ResolvedNodeProps = { values: {}, setters: {} }

/** 内联样式；Svelte 的 `style={...}` 只认字符串，这里先按对象组装再转换。 */
export type A2uiStyle = Record<string, string | number>

/**
 * 内联样式对象 → `style` 属性字符串。
 *
 * Svelte 的 `style={...}` 只接受字符串（对象会被忽略），而布局映射与 weight 都是对象；
 * 这里统一转一次，顺便把 camelCase 改成 kebab-case。
 * 不写死颜色/字体/圆角：值只来自 A2UI 属性映射与最小可操作几何。
 */
export function styleOf(style: A2uiStyle | undefined): string | undefined {
  if (!style) return undefined
  const parts: string[] = []
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null || value === "") continue
    const property = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    parts.push(`${property}: ${value}`)
  }
  return parts.length > 0 ? parts.join("; ") : undefined
}

/** 组件节点，或返回节点的 getter（Svelte 里 prop 会变，getter 才能跟着重新订阅）。 */
export type A2uiNodeSource = ComponentNode | undefined | (() => ComponentNode | undefined)

function resolveNode(source: A2uiNodeSource): ComponentNode | undefined {
  return typeof source === "function" ? source() : source
}

function snapshotOf(node: ComponentNode | undefined): ResolvedNodeProps {
  return node ? readNodeProps(peekValue(node.props)) : EMPTY_PROPS
}

export interface A2uiNodeView {
  /** 已解包的属性快照；随 dataModel 变化自动更新。 */
  readonly values: A2uiProps
  /** 可直接透传到部件根元素的 ARIA / data 属性。 */
  readonly attrs: Record<string, string>
  /** `attrs` 里的 `data-a2ui-*`：留在组件根节点上，用于测试与宿主选样式。 */
  readonly dataAttrs: Record<string, string>
  /** `attrs` 里的 `aria-*`：表单组件要挂到真正的控件上，而不是外层容器。 */
  readonly ariaAttrs: Record<string, string>
  /** A2UI `weight` → flex-grow；没有 weight 时为 `undefined`。 */
  readonly weightStyle: A2uiStyle | undefined
  children: (key?: string) => ComponentNode[]
  child: (key?: string) => ComponentNode | undefined
  /** 写回 dataModel；字面量属性返回 `false`，不会静默生效。 */
  set: (key: string, value: A2uiPropValue) => boolean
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
}

/**
 * 把一个 `ComponentNode` 桥接成 Svelte 可渲染的视图。
 *
 * web_core 用的是 Preact signals，Svelte 看不见它；这里用一次 `effect` 订阅
 * `node.props`，把快照写进 `$state`。只订阅当前节点，不做深代理 ——
 * 上千节点的 surface 也不会把整棵树变成响应式对象。
 *
 * 首帧直接读一次：SSR 与首次客户端渲染都能拿到真实属性，
 * 不会先渲染一层空壳再补内容（`$effect` 在 SSR 里本来就不跑）。
 *
 * 必须在组件初始化期间调用（`$effect` 属于当前组件）。
 */
export function useA2uiNode(source: A2uiNodeSource): A2uiNodeView {
  let snapshot = $state<ResolvedNodeProps>(snapshotOf(resolveNode(source)))

  $effect(() => {
    const node = resolveNode(source)
    snapshot = snapshotOf(node)
    if (!node) return

    return effect(() => {
      getValue(node.props)
      snapshot = readNodeProps(peekValue(node.props))
    })
  })

  const validation = $derived(validationOf(snapshot.values))
  /** 用户是否写过值：没写过就先不显示校验提示（协议没有 touched，这是渲染器决策）。 */
  let touched = $state(false)
  const reveal = $derived(revealOf(validation, touched, snapshot.values.value))

  return {
    get values() {
      return snapshot.values
    },
    get dataAttrs(): Record<string, string> {
      const node = resolveNode(source)
      return node ? { "data-a2ui-component": node.type, "data-a2ui-state": node.state } : {}
    },
    get ariaAttrs() {
      return ariaAttributesOf(snapshot.values)
    },
    get attrs() {
      const node = resolveNode(source)
      const aria = ariaAttributesOf(snapshot.values)
      return node
        ? { "data-a2ui-component": node.type, "data-a2ui-state": node.state, ...aria }
        : aria
    },
    get weightStyle() {
      const weight = snapshot.values.weight
      return typeof weight === "number" && Number.isFinite(weight) ? { flexGrow: weight } : undefined
    },
    children: (key = "children") => childNodesOf(snapshot.values[key]),
    child: (key = "child") => childNodeOf(snapshot.values[key]),
    set: (key, value) => {
      const setter = snapshot.setters[key]
      if (!setter) return false
      touched = true
      setter(value)
      return true
    },
    get accessibility() {
      return accessibilityOf(snapshot.values)
    },
    get valid() {
      return validation.valid
    },
    get errors() {
      return validation.errors
    },
    get results() {
      return validation.results
    },
    get touched() {
      return touched
    },
    get invalid() {
      return reveal.invalid
    },
    get message() {
      return reveal.message
    },
  }
}

export interface A2uiSurfaceView {
  /** 当前根节点；`deleteSurface` 之后变 `undefined`，surface 随之清空。 */
  readonly root: ComponentNode | undefined
}

/**
 * 订阅一个 surface 的根节点。
 *
 * `store.getRoot()` 是同步读，所以初始化时先取一次（SSR 也能出内容），
 * 再订阅后续替换。返回的是带 getter 的视图，而不是快照值 ——
 * Svelte 的 `$state` 只有被读取时才会追踪，直接返回值会失去响应性。
 */
export function useSurfaceRoot(source: string | (() => string)): A2uiSurfaceView {
  const { store } = getA2uiContext()
  const surfaceId = () => (typeof source === "function" ? source() : source)

  let root = $state<ComponentNode | undefined>(store.getRoot(surfaceId()))

  $effect(() => {
    const id = surfaceId()
    root = store.getRoot(id)
    return store.subscribeSurface(id, () => {
      root = store.getRoot(id)
    })
  })

  return {
    get root() {
      return root
    },
  }
}
