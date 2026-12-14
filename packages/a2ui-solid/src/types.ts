import type { ComponentNode } from "@ui-sdk-a2ui/core"

/**
 * 每个 A2UI 组件实现收到的唯一 prop。
 *
 * 与 Vue 适配器的 `defineProps<{ node: ComponentNode }>()`、React 适配器的同名类型等价：
 * 组件只认节点，所有状态从 dataModel 读、经 `set()` 写回。
 *
 * Solid 的 props 是响应式值：组件体里读 `props.node` 会订阅节点替换，
 * 因此不要解构（`function A2uiText({ node })` 会把响应式读死）。
 */
export interface A2uiNodeProps {
  node: ComponentNode
}
