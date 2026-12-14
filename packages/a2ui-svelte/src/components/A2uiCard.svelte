<script lang="ts">
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { styleOf, useA2uiNode } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const content = $derived(view.child())
</script>

<!-- 单子节点的分组容器。 -->
<div {...view.attrs} style={styleOf(view.weightStyle)}>
  {#if content}<ComponentHost node={content} />{/if}
</div>
