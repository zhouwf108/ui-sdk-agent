import { createEffect, createMemo, createSignal, type Accessor } from "solid-js"
import type { JSX } from "@solidjs/web"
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
  /** 当前节点；节点被替换时（例如 surface 重建）跟着换。 */
  node: Accessor<ComponentNode>
  /** 已解包的属性快照；随 dataModel 变化自动更新。 */
  values: Accessor<A2uiProps>
  /** 可直接透传到部件根元素的 ARIA / data 属性。 */
  attrs: Accessor<Record<string, string>>
  /** `attrs` 里的 `data-a2ui-*`：留在组件根节点上，用于测试与宿主选样式。 */
  dataAttrs: Accessor<Record<string, string>>
  /** `attrs` 里的 `aria-*`：表单组件要挂到真正的控件上，而不是外层容器。 */
  ariaAttrs: Accessor<Record<string, string>>
  /** A2UI `weight` → `flex-grow`；没有 weight 时为 `undefined`。 */
  weightStyle: Accessor<JSX.CSSProperties | undefined>
  children: (key?: string) => ComponentNode[]
  child: (key?: string) => ComponentNode | undefined
  /** 写回 dataModel；字面量属性返回 `false`，不会静默生效。 */
  set: (key: string, value: A2uiPropValue) => boolean
  accessibility: Accessor<A2uiAccessibility>
  /** `@checks` 的原始结果，未经「该不该显示」过滤。 */
  valid: Accessor<boolean>
  errors: Accessor<string[]>
  results: Accessor<A2uiValidationResult[]>
  /** 用户是否在这个节点上写过值：字段组件据此决定校验提示的时机。 */
  touched: Accessor<boolean>
  /** 此刻该显示的 invalid；没到该提示的时候是 `undefined`。 */
  invalid: Accessor<true | undefined>
  /** 此刻该显示的第一条错误文案。 */
  message: Accessor<string | undefined>
}

function snapshotOf(node: ComponentNode | undefined): ResolvedNodeProps {
  return node ? readNodeProps(peekValue(node.props)) : EMPTY_PROPS
}

/**
 * 把一个 `ComponentNode` 桥接成 Solid 可渲染的视图。
 *
 * web_core 用的是 Preact signals，Solid 看不见它；这里用一次 Preact `effect` 订阅
 * `node.props`，把「有新值」记进一个 Solid signal，再让 `createMemo` 在 Solid
 * 的跟踪上下文里同步读属性。只订阅当前节点，不做深代理 ——
 * 上千节点的 surface 也不会把整棵树变成响应式对象。
 *
 * 其余字段都是 accessor（`values()` / `attrs()` …）：Solid 的组件体只跑一次，
 * 返回快照值会让界面冻在首帧；返回 accessor 才能让每个 JSX 表达式各自订阅，
 * 一个节点的 props 变化只重跑用到它的那几个 DOM 绑定。
 *
 * 首帧同步读一次属性：`createMemo` 是跟踪作用域，挂载时就能渲染真实内容，
 * 不会先出一层空壳。`ownedWrite: true` 是给「外部订阅写内部 signal」开的口子 ——
 * Preact 的 effect 可能在组件体 / 渲染阶段同步触发，默认的写入守卫会把它当成非法写入。
 */
export function createA2uiNode(node: Accessor<ComponentNode>): A2uiNodeView {
  const [version, setVersion] = createSignal(0, { ownedWrite: true })

  createEffect(
    () => node(),
    (current) => {
      // 节点被替换：重订阅新节点的 dataModel。Preact effect 的首次执行也会读一次
      // 当前值，正好把首帧之后的变化接上。
      return effect(() => {
        getValue(current.props)
        setVersion((value) => value + 1)
      })
    },
  )

  const snapshot = createMemo(() => {
    version()
    return snapshotOf(node())
  })

  const values = () => snapshot().values

  const dataAttrs = createMemo<Record<string, string>>(() => {
    const current = node()
    return { "data-a2ui-component": current.type, "data-a2ui-state": current.state }
  })
  const ariaAttrs = createMemo(() => ariaAttributesOf(values()))
  const attrs = createMemo(() => ({ ...dataAttrs(), ...ariaAttrs() }))

  const weightStyle = createMemo<JSX.CSSProperties | undefined>(() => {
    const weight = values().weight
    return typeof weight === "number" && Number.isFinite(weight) ? { "flex-grow": weight } : undefined
  })

  const validation = createMemo(() => validationOf(values()))
  /** 用户是否写过值：没写过就先不显示校验提示（协议没有 touched，这是渲染器决策）。 */
  const [touched, setTouched] = createSignal(false)
  const reveal = createMemo(() => revealOf(validation(), touched(), values().value))
  const accessibility = createMemo(() => accessibilityOf(values()))

  return {
    node,
    values,
    dataAttrs,
    ariaAttrs,
    attrs,
    weightStyle,
    children: (key = "children") => childNodesOf(values()[key]),
    child: (key = "child") => childNodeOf(values()[key]),
    set: (key, value) => {
      const setter = snapshot().setters[key]
      if (!setter) return false
      setTouched(true)
      setter(value)
      return true
    },
    accessibility,
    valid: () => validation().valid,
    errors: () => validation().errors,
    results: () => validation().results,
    touched,
    invalid: () => reveal().invalid,
    message: () => reveal().message,
  }
}

/**
 * 订阅一个 surface 的根节点。
 *
 * `store.getRoot()` 是同步读，所以挂载时先取一次，再订阅后续替换；
 * `deleteSurface` 之后根节点变 `undefined`，`<A2uiSurface>` 随之清空。
 *
 * `subscribeSurface` 的回调来自 Preact 的 effect，与 Solid 的调度无关，
 * 因此同样用 signal 承接（`ownedWrite` 允许在渲染阶段被写入）。
 */
export function createSurfaceRoot(surfaceId: string | Accessor<string>): Accessor<ComponentNode | undefined> {
  const { store } = useA2uiContext()
  const readId = typeof surfaceId === "function" ? surfaceId : () => surfaceId
  const [root, setRoot] = createSignal<ComponentNode | undefined>(store.getRoot(readId()), { ownedWrite: true })

  createEffect(
    () => readId(),
    (id) => {
      setRoot(store.getRoot(id))
      return store.subscribeSurface(id, () => setRoot(store.getRoot(id)))
    },
  )

  return root
}
