import { isComponentNode, type ComponentNode } from "@ui-sdk-a2ui/core"

/**
 * `Tabs.tabs[] = { title, child }` 的展开。
 *
 * 子节点藏在对象数组里，`child` 已由 web_core 解析成节点。标题是 `DynamicString`；
 * 类型不对时给空串 —— 空标签页仍然可点，不至于整组失效。
 * 同一个子节点挂到两个 tab 上是畸形数据，后出现的那个丢弃（`value` 必须唯一）。
 *
 * 与 `@ui-sdk-a2ui/vue` 的 `A2uiTabs.vue`、`@ui-sdk-a2ui/react` 的 `tabs.ts` 一致；
 * 等下一个功能版本再统一提到 core。
 */
export interface A2uiTabEntry {
  /** ui-sdk 用 `value` 配对 tab 与 panel；复用节点 `instanceId`，数据更新重建后仍能对上。 */
  value: string
  title: string
  node: ComponentNode
}

export function tabEntriesOf(raw: unknown): A2uiTabEntry[] {
  if (!Array.isArray(raw)) return []
  const entries: A2uiTabEntry[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const node = record.child
    if (!isComponentNode(node)) continue
    const value = String(node.instanceId)
    if (seen.has(value)) continue
    seen.add(value)
    const title = record.title
    entries.push({
      value,
      title: typeof title === "string" ? title : typeof title === "number" ? String(title) : "",
      node,
    })
  }
  return entries
}
