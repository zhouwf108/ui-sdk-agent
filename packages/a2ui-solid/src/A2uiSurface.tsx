import { createEffect, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import type { A2uiAction } from "@ui-sdk-a2ui/core"
import { ComponentHost } from "./ComponentHost"
import { useA2uiContext } from "./context"
import { createSurfaceRoot } from "./reactive"

export interface A2uiSurfaceProps {
  surfaceId: string
  /** 任意组件派发的 action；只要 surfaceId 匹配就回调。 */
  onAction?: (action: A2uiAction) => void
  /** surface 还没有根节点时渲染的内容（Vue 版的 `#placeholder` 插槽）。 */
  placeholder?: JSX.Element
}

/** 一个 surface 的外壳：订阅根节点，并把 action 冒泡给宿主。 */
export function A2uiSurface(props: A2uiSurfaceProps) {
  const { store } = useA2uiContext()
  const root = createSurfaceRoot(() => props.surfaceId)

  createEffect(
    () => ({ surfaceId: props.surfaceId, onAction: props.onAction }),
    ({ surfaceId, onAction }) => {
      if (!onAction) return
      // effectFn 的返回值就是清理函数：surfaceId 变了会先退订旧的再订新的。
      return store.subscribeActions((action) => {
        if (action.surfaceId === surfaceId) onAction(action)
      })
    },
  )

  return (
    <div data-a2ui-surface="" data-surface-id={props.surfaceId}>
      <Show when={root()} fallback={props.placeholder}>
        {(node) => <ComponentHost node={node()} />}
      </Show>
    </div>
  )
}
