<script lang="ts">
  import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/svelte/tabs"
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { styleOf, useA2uiNode } from "../reactive.svelte"
  import { tabEntriesOf } from "@ui-sdk-a2ui/core"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  /**
   * `tabs[] = { title, child }` → ui-sdk 的 Tabs 组合。
   *
   * 选中项是本地视图状态：协议里 `Tabs` 只有 `tabs[]`，没有 selected 索引，
   * 也不该为此写回 dataModel。默认第一个可见项，与官方 Lit 参考实现一致。
   */
  const entries = $derived(tabEntriesOf(view.values.tabs))
  let selected = $state<string | null>(null)
  const current = $derived(entries.find((entry) => entry.value === selected)?.value ?? entries[0]?.value ?? null)
</script>

{#if entries.length > 0}
  <div {...view.dataAttrs} style={styleOf(view.weightStyle)}>
    <Tabs
      value={current}
      onValueChange={(next) => {
        selected = typeof next === "string" ? next : null
      }}
    >
      <TabsList {...view.ariaAttrs}>
        {#each entries as entry (entry.value)}
          <TabsTab value={entry.value}>{entry.title}</TabsTab>
        {/each}
      </TabsList>
      {#each entries as entry (entry.value)}
        <TabsPanel value={entry.value}>
          <ComponentHost node={entry.node} />
        </TabsPanel>
      {/each}
    </Tabs>
  </div>
{/if}
