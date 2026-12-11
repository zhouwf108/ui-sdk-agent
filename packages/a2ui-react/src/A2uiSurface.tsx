import { useEffect } from "react"
import type { ReactNode } from "react"
import type { A2uiAction } from "@ui-sdk-a2ui/core"
import { ComponentHost } from "./ComponentHost"
import { useA2uiContext } from "./context"
import { useSurfaceRoot } from "./reactive"

export interface A2uiSurfaceProps {
  surfaceId: string
  /** 任意组件派发的 action；只要 surfaceId 匹配就回调。 */
  onAction?: (action: A2uiAction) => void
  /** surface 还没有根节点时渲染的内容（Vue 版的 `#placeholder` 插槽）。 */
  placeholder?: ReactNode
}

/** 一个 surface 的外壳：订阅根节点，并把 action 冒泡给宿主。 */
export function A2uiSurface({ surfaceId, onAction, placeholder = null }: A2uiSurfaceProps) {
  const { store } = useA2uiContext()
  const root = useSurfaceRoot(surfaceId)

  useEffect(() => {
    if (!onAction) return
    return store.subscribeActions((action) => {
      if (action.surfaceId === surfaceId) onAction(action)
    })
  }, [store, surfaceId, onAction])

  return (
    <div data-a2ui-surface="" data-surface-id={surfaceId}>
      {root ? <ComponentHost node={root} /> : placeholder}
    </div>
  )
}
