import { computed, inject, onScopeDispose, provide, shallowRef, toValue, watch } from "vue"
import type { ComputedRef, InjectionKey, MaybeRefOrGetter, ShallowRef } from "vue"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { effect, getValue, peekValue } from "@ui-sdk-a2ui/core"
import { childNodeOf, childNodesOf, MAX_RENDER_DEPTH } from "@ui-sdk-a2ui/core"
import { readNodeProps } from "@ui-sdk-a2ui/core"
import type { A2uiAccessibility, A2uiProps, A2uiValidationResult, ResolvedNodeProps, Unsubscribe } from "@ui-sdk-a2ui/core"
import { accessibilityOf, ariaAttributesOf, revealOf, validationOf } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "./context"

/** 递归深度，由 `ComponentHost` 逐层 provide，避免作为 prop 落到 DOM 上。 */
export const A2UI_DEPTH: InjectionKey<number> = Symbol("a2ui-depth")

const EMPTY_PROPS: ResolvedNodeProps = { values: {}, setters: {} }

export interface A2uiNodeView {
  /** 已解包的属性快照；随 dataModel 变化自动更新。 */
  values: ShallowRef<A2uiProps>
  /** 可直接透传到部件根元素的 ARIA / data 属性。 */
  attrs: ComputedRef<Record<string, string>>
  /** `attrs` 里的 `data-a2ui-*`：留在组件根节点上，用于测试与宿主选样式。 */
  dataAttrs: ComputedRef<Record<string, string>>
  /** `attrs` 里的 `aria-*`：表单组件要挂到真正的控件上，而不是外层容器。 */
  ariaAttrs: ComputedRef<Record<string, string>>
  /** A2UI `weight` → flex-grow；没有 weight 时为 `undefined`。 */
  weightStyle: ComputedRef<{ flexGrow: number } | undefined>
  children: (key?: string) => ComponentNode[]
  child: (key?: string) => ComponentNode | undefined
  /** 写回 dataModel；字面量属性返回 `false`，不会静默生效。 */
  set: (key: string, value: unknown) => boolean
  accessibility: ComputedRef<A2uiAccessibility>
  /** `@checks` 的原始结果，未经「该不该显示」过滤。 */
  valid: ComputedRef<boolean>
  errors: ComputedRef<string[]>
  results: ComputedRef<A2uiValidationResult[]>
  /** 用户是否在这个节点上写过值：字段组件据此决定校验提示的时机。 */
  touched: ComputedRef<boolean>
  /** 此刻该显示的 invalid；没到该提示的时候是 `undefined`。 */
  invalid: ComputedRef<true | undefined>
  /** 此刻该显示的第一条错误文案。 */
  message: ComputedRef<string | undefined>
}

/**
 * 把一个 `ComponentNode` 桥接成 Vue 的响应式视图。
 *
 * web_core 用的是 Preact signals，Vue 的 `computed` 看不见它；
 * 因此这里用一次 `effect` 订阅 `node.props`，把快照写进 `shallowRef`。
 * 只订阅当前节点，不做深代理 —— 上千节点的 surface 也不会把整棵树变成响应式对象。
 */
export function useA2uiNode(node: MaybeRefOrGetter<ComponentNode | undefined>): A2uiNodeView {
  const snapshot = shallowRef<ResolvedNodeProps>(EMPTY_PROPS)
  const nodeType = shallowRef("")
  const nodeState = shallowRef("")
  let stopEffect: (() => void) | undefined

  const bind = (target: ComponentNode) => {
    stopEffect?.()
    nodeType.value = target.type
    nodeState.value = target.state
    snapshot.value = readNodeProps(peekValue(target.props))
    stopEffect = effect(() => {
      getValue(target.props)
      snapshot.value = readNodeProps(peekValue(target.props))
    })
  }

  watch(
    () => toValue(node),
    (target) => {
      if (target) {
        bind(target)
        return
      }
      stopEffect?.()
      stopEffect = undefined
      snapshot.value = EMPTY_PROPS
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    stopEffect?.()
    stopEffect = undefined
  })

  const values = computed(() => snapshot.value.values)
  const validation = computed(() => validationOf(values.value))
  /** 用户是否写过值：没写过就先不显示校验提示（协议没有 touched，这是渲染器决策）。 */
  const touched = shallowRef(false)
  const reveal = computed(() => revealOf(validation.value, touched.value, values.value.value))

  const dataAttrs = computed<Record<string, string>>(() => ({
    "data-a2ui-component": nodeType.value,
    "data-a2ui-state": nodeState.value,
  }))

  const ariaAttrs = computed<Record<string, string>>(() => ariaAttributesOf(snapshot.value.values))

  const attrs = computed<Record<string, string>>(() => ({ ...dataAttrs.value, ...ariaAttrs.value }))

  const weightStyle = computed(() => {
    const weight = snapshot.value.values.weight
    return typeof weight === "number" && Number.isFinite(weight) ? { flexGrow: weight } : undefined
  })

  return {
    values,
    attrs,
    dataAttrs,
    ariaAttrs,
    weightStyle,
    children: (key = "children") => childNodesOf(snapshot.value.values[key]),
    child: (key = "child") => childNodeOf(snapshot.value.values[key]),
    set: (key, value) => {
      const setter = snapshot.value.setters[key]
      if (!setter) return false
      touched.value = true
      setter(value)
      return true
    },
    accessibility: computed(() => accessibilityOf(snapshot.value.values)),
    valid: computed(() => validation.value.valid),
    errors: computed(() => validation.value.errors),
    results: computed(() => validation.value.results),
    touched: computed(() => touched.value),
    invalid: computed(() => reveal.value.invalid),
    message: computed(() => reveal.value.message),
  }
}

/**
 * 订阅一个 surface 的根节点。
 *
 * `store.getRoot()` 是同步读，所以挂载时先取一次，再订阅后续替换；
 * `deleteSurface` 之后根节点变 `undefined`，`<A2uiSurface>` 随之清空。
 */
export function useSurfaceRoot(surfaceId: MaybeRefOrGetter<string>): ShallowRef<ComponentNode | undefined> {
  const context = useA2uiContext()
  const root = shallowRef<ComponentNode | undefined>(undefined)
  let unsubscribe: Unsubscribe | undefined

  const bind = (id: string) => {
    unsubscribe?.()
    unsubscribe = undefined
    root.value = context.store.getRoot(id)
    unsubscribe = context.store.subscribeSurface(id, () => {
      root.value = context.store.getRoot(id)
    })
  }

  watch(
    () => toValue(surfaceId),
    (id) => {
      if (id) bind(id)
      else {
        unsubscribe?.()
        unsubscribe = undefined
        root.value = undefined
      }
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    unsubscribe?.()
    unsubscribe = undefined
  })

  return root
}

/** 当前递归深度；超过上限时 `ComponentHost` 会停止下钻。 */
export function useA2uiDepth(): number {
  return inject(A2UI_DEPTH, 0)
}

/** `ComponentHost` 用来给子树递增深度。 */
export function provideA2uiDepth(depth: number): void {
  provide(A2UI_DEPTH, depth)
}

export { MAX_RENDER_DEPTH }
