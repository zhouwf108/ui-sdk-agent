import { createSignal, For, Show } from "solid-js"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"
import { ComponentHost } from "../ComponentHost"
import { createA2uiNode } from "../reactive"
import { tabEntriesOf } from "@ui-sdk-a2ui/core"
import type { A2uiNodeProps } from "../types"

/**
 * `tabs[] = { title, child }` → ui-sdk 的 Tabs 组合。
 *
 * 选中项是本地视图状态：协议里 `Tabs` 只有 `tabs[]`，没有 selected 索引，
 * 也不该为此写回 dataModel。默认第一个可见项，与官方 Lit 参考实现一致。
 */
export function A2uiTabs(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const entries = () => tabEntriesOf(view.values().tabs)
  const [selected, setSelected] = createSignal<string | null>(null)
  const current = () => entries().find((entry) => entry.value === selected())?.value ?? entries()[0]?.value ?? null

  return (
    <Show when={entries().length > 0}>
      <div {...view.dataAttrs()} style={view.weightStyle()}>
        <Tabs value={current()} onValueChange={(next) => setSelected(typeof next === "string" ? next : null)}>
          <TabsList {...view.ariaAttrs()}>
            <For each={entries()}>{(entry) => <TabsTab value={entry.value}>{entry.title}</TabsTab>}</For>
          </TabsList>
          <For each={entries()}>
            {(entry) => (
              <TabsPanel value={entry.value}>
                <ComponentHost node={entry.node} />
              </TabsPanel>
            )}
          </For>
        </Tabs>
      </div>
    </Show>
  )
}
