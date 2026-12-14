<script lang="ts">
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { listStyle } from "../layout"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const layout = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), ...listStyle(view.values), minWidth: 0 })
</script>

<!-- 可滚动列表：只让主轴方向滚动，尺寸由宿主决定。 -->
<div {...view.attrs} style={styleOf(layout)}>
  {#each view.children() as child (child.instanceId)}
    <ComponentHost node={child} />
  {/each}
</div>
