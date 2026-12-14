<script lang="ts">
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { stackStyle } from "../layout"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const layout = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), ...stackStyle(view.values, "row") })
</script>

<!-- 横向 flex 布局；间距与视觉由宿主决定。 -->
<div {...view.attrs} style={styleOf(layout)}>
  {#each view.children() as child (child.instanceId)}
    <ComponentHost node={child} />
  {/each}
</div>
