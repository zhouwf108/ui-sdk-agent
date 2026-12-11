import { isComponentNode } from "./adapter"
import type { ComponentNode } from "./adapter"
import type { A2uiChildRef } from "./types"

/**
 * 递归渲染的深度上限。
 *
 * web_core 的 `NodeResolver` 已经会把环变成 `state: "cyclic"` 的占位节点，
 * 这里再兜一层，防止畸形数据把 Vue 的组件递归撑爆。
 */
export const MAX_RENDER_DEPTH = 32

/** 子节点属性 → `ComponentNode[]`。单节点、数组、空值都能吃。 */
export function childNodesOf(value: unknown): ComponentNode[] {
  if (isComponentNode(value)) return [value]
  if (!Array.isArray(value)) return []
  return value.filter(isComponentNode)
}

/** 单子节点属性（`Card.child`、`Button.child`）→ `ComponentNode | undefined`。 */
export function childNodeOf(value: unknown): ComponentNode | undefined {
  if (isComponentNode(value)) return value
  if (Array.isArray(value)) return value.find(isComponentNode)
  return undefined
}

/**
 * 深挖嵌套结构里的子节点，用于 `Tabs.tabs[] = { title, child }` 这类
 * 「子节点藏在对象数组里」的组件。只走普通对象与数组，函数与节点不再深入。
 */
export function collectChildNodes(value: unknown, out: ComponentNode[] = [], depth = 0): ComponentNode[] {
  if (depth > 8 || value == null) return out
  if (isComponentNode(value)) {
    out.push(value)
    return out
  }
  if (Array.isArray(value)) {
    for (const item of value) collectChildNodes(item, out, depth + 1)
    return out
  }
  if (typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectChildNodes(item, out, depth + 1)
    }
  }
  return out
}

/** 带上数据作用域的子节点视图，便于宿主做调试与埋点。 */
export function childRefsOf(value: unknown): A2uiChildRef[] {
  return childNodesOf(value).map((node) => ({ node, basePath: node.dataPath }))
}
