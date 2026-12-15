import { useState } from "react"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { tabEntriesOf } from "@ui-sdk-a2ui/core"
import { ComponentHost } from "../ComponentHost"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * `tabs[] = { title, child }` → ui-sdk 的 Tabs 组合。
 *
 * 选中项是本地视图状态：协议里 `Tabs` 只有 `tabs[]`，没有 selected 索引，
 * 也不该为此写回 dataModel。默认第一个可见项，与官方 Lit 参考实现一致。
 */
export function A2uiTabs({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(node)

  const entries = tabEntriesOf(values.tabs)
  const [selected, setSelected] = useState<string | null>(null)
  const current = entries.find((entry) => entry.value === selected)?.value ?? entries[0]?.value ?? null

  if (entries.length === 0) return null

  return (
    <div {...dataAttrs} style={weightStyle}>
      <Tabs value={current} onValueChange={(next) => setSelected(typeof next === "string" ? next : null)}>
        <TabsList {...(ariaAttrs as Record<string, string>)}>
          {entries.map((entry) => (
            <TabsTab key={entry.value} value={entry.value}>
              {entry.title}
            </TabsTab>
          ))}
        </TabsList>
        {entries.map((entry) => (
          <TabsPanel key={entry.value} value={entry.value}>
            <ComponentHost node={entry.node} />
          </TabsPanel>
        ))}
      </Tabs>
    </div>
  )
}
