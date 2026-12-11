import type { ComponentNode } from "@ui-sdk-a2ui/core"

/**
 * 每个 A2UI 组件实现收到的唯一 prop。
 *
 * 与 Vue 适配器的 `defineProps<{ node: ComponentNode }>()` 等价：
 * 组件只认节点，所有状态从 dataModel 读、经 `set()` 写回。
 */
export interface A2uiNodeProps {
  node: ComponentNode
}
