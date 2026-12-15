import { mediaFallbackStateOf } from "@ui-sdk-a2ui/core"
import type { A2uiMediaFallbackState, A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import type { A2uiComponentContext } from "./types"

/**
 * 媒体兜底的 DOM 绑定。
 *
 * 六个适配器共用 core 的 `mediaFallbackStateOf()`，这里只负责把钩子返回值落到 DOM：
 * 原生 `<img>` / `<video>` / `<audio>` 必须留在文档里（只是 `hidden`），否则拿不到
 * `load` / `loadedmetadata` / `error` 事件；兜底节点插在它旁边。
 */
export interface MediaFallbackBinding {
  /**
   * 按当前状态同步兜底节点；返回 `true` 表示兜底接管，原生元素应隐藏。
   *
   * 状态没变时不重建节点：`watch()` 每次属性变化都会跑，兜底内容通常与媒体状态无关，
   * 重建会把宿主节点里的状态（展开、滚动）一起丢掉。
   */
  sync(status: A2uiMediaStatus, fallbackVariant?: string): boolean
  /** 卸载时摘掉兜底节点。 */
  destroy(): void
}

function keyOf(state: A2uiMediaFallbackState): string {
  return `${state.status}\u0000${state.variant}\u0000${state.description ?? ""}`
}

export function bindMediaFallback(ctx: A2uiComponentContext, container: Element): MediaFallbackBinding {
  let node: Node | null = null
  let key = ""

  const detach = (): void => {
    if (node) node.parentNode?.removeChild(node)
    node = null
    key = ""
  }

  ctx.cleanup(detach)

  return {
    sync(status, fallbackVariant = "") {
      const render = ctx.host.renderMediaFallback
      const state = render ? mediaFallbackStateOf(ctx.node, ctx.values, status, fallbackVariant) : undefined
      if (!render || !state) {
        detach()
        return false
      }

      const nextKey = keyOf(state)
      if (node && nextKey === key) return true

      const rendered = render(state)
      if (rendered == null) {
        detach()
        return false
      }

      const next = typeof rendered === "string" ? document.createTextNode(rendered) : rendered
      if (node?.parentNode) node.parentNode.replaceChild(next, node)
      else container.append(next)
      node = next
      key = nextKey
      return true
    },
    destroy: detach,
  }
}
