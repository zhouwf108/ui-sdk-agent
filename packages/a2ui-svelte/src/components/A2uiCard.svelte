<script lang="ts">
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { cardStyle } from "../layout"
  import { styleOf, useA2uiNode } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const content = $derived(view.child())

  /** 常驻的卡片几何：协议只有 `child` + `weight`，内边距与描边在这里补。 */
  const box = $derived(styleOf({ ...cardStyle(), ...view.weightStyle }))
</script>

<!-- 单子节点的分组容器。 -->
<div {...view.attrs} style={box}>
  {#if content}<ComponentHost node={content} />{/if}
</div>
