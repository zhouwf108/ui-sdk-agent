import { useEffect, useState } from "react"
import type { CSSProperties } from "react"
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
import { useA2uiContext } from "./context"

const EMPTY_PROPS: ResolvedNodeProps = { values: {}, setters: {} }

export interface A2uiNodeView {
  /** 已解包的属性快照；随 dataModel 变化自动更新。 */
  values: A2uiProps
  /** 可直接透传到部件根元素的 ARIA / data 属性。 */
  attrs: Record<string, string>
  /** `attrs` 里的 `data-a2ui-*`：留在组件根节点上，用于测试与宿主选样式。 */
  dataAttrs: Record<string, string>
  /** `attrs` 里的 `aria-*`：表单组件要挂到真正的控件上，而不是外层容器。 */
  ariaAttrs: Record<string, string>
  /** A2UI `weight` → flex-grow；没有 weight 时为 `undefined`。 */
  weightStyle: CSSProperties | undefined
  children: (key?: string) => ComponentNode[]
  child: (key?: string) => ComponentNode | undefined
  /** 写回 dataModel；字面量属性返回 `false`，不会静默生效。 */
  set: (key: string, value: A2uiPropValue) => boolean
  accessibility: A2uiAccessibility
  /** `@checks` 的原始结果，未经「该不该显示」过滤。 */
  valid: boolean
  errors: string[]
  results: A2uiValidationResult[]
  /** 用户是否在这个节点上写过值：字段组件据此决定校验提示的时机。 */
  touched: boolean
  /** 此刻该显示的 invalid；没到该提示的时候是 `undefined`。 */
  invalid: true | undefined
  /** 此刻该显示的第一条错误文案。 */
  message: string | undefined
}

function snapshotOf(node: ComponentNode | undefined): ResolvedNodeProps {
  return node ? readNodeProps(peekValue(node.props)) : EMPTY_PROPS
}

/**
 * 把一个 `ComponentNode` 桥接成 React 可渲染的视图。
 *
 * web_core 用的是 Preact signals，React 看不见它；这里用一次 `effect` 订阅
 * `node.props`，把快照写进 state。只订阅当前节点，不做深代理 ——
 * 上千节点的 surface 也不会把整棵树变成响应式对象。
 *
 * 首帧用 `useState` 的惰性初值直接读一次：SSR 与首次客户端渲染都能拿到真实属性，
 * 不会先渲染一层空壳再补内容。
 */
export function useA2uiNode(node: ComponentNode | undefined): A2uiNodeView {
  const [snapshot, setSnapshot] = useState<ResolvedNodeProps>(() => snapshotOf(node))

  useEffect(() => {
    setSnapshot(snapshotOf(node))
    if (!node) return
    return effect(() => {
      getValue(node.props)
      setSnapshot(readNodeProps(peekValue(node.props)))
    })
  }, [node])

  const validation = validationOf(snapshot.values)
  /** 用户是否写过值：没写过就先不显示校验提示（协议没有 touched，这是渲染器决策）。 */
  const [touched, setTouched] = useState(false)
  const reveal = revealOf(validation, touched, snapshot.values.value)
  const weight = snapshot.values.weight
  const dataAttrs: Record<string, string> = node
    ? { "data-a2ui-component": node.type, "data-a2ui-state": node.state }
    : {}
  const ariaAttrs = ariaAttributesOf(snapshot.values)

  return {
    values: snapshot.values,
    dataAttrs,
    ariaAttrs,
    attrs: { ...dataAttrs, ...ariaAttrs },
    weightStyle: typeof weight === "number" && Number.isFinite(weight) ? { flexGrow: weight } : undefined,
    children: (key = "children") => childNodesOf(snapshot.values[key]),
    child: (key = "child") => childNodeOf(snapshot.values[key]),
    set: (key, value) => {
      const setter = snapshot.setters[key]
      if (!setter) return false
      setTouched(true)
      setter(value)
      return true
    },
    accessibility: accessibilityOf(snapshot.values),
    valid: validation.valid,
    errors: validation.errors,
    results: validation.results,
    touched,
    invalid: reveal.invalid,
    message: reveal.message,
  }
}

/**
 * 订阅一个 surface 的根节点。
 *
 * `store.getRoot()` 是同步读，所以挂载时先取一次，再订阅后续替换；
 * `deleteSurface` 之后根节点变 `undefined`，`<A2uiSurface>` 随之清空。
 */
export function useSurfaceRoot(surfaceId: string): ComponentNode | undefined {
  const { store } = useA2uiContext()
  const [root, setRoot] = useState<ComponentNode | undefined>(() => store.getRoot(surfaceId))

  useEffect(() => {
    setRoot(store.getRoot(surfaceId))
    return store.subscribeSurface(surfaceId, () => setRoot(store.getRoot(surfaceId)))
  }, [store, surfaceId])

  return root
}
