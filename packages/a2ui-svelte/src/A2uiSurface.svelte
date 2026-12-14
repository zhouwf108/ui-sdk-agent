<script lang="ts">
  import type { A2uiSurfaceProps } from "./types"
  import ComponentHost from "./ComponentHost.svelte"
  import { getA2uiContext } from "./context"
  import { useSurfaceRoot } from "./reactive.svelte"

  let { surfaceId, onAction, placeholder }: A2uiSurfaceProps = $props()

  const { store } = getA2uiContext()
  const surface = useSurfaceRoot(() => surfaceId)

  $effect(() => {
    const handler = onAction
    if (!handler) return
    return store.subscribeActions((action) => {
      if (action.surfaceId === surfaceId) handler(action)
    })
  })
</script>

<!-- 一个 surface 的外壳：订阅根节点，并把 action 冒泡给宿主。 -->
<div data-a2ui-surface="" data-surface-id={surfaceId}>
  {#if surface.root}
    <ComponentHost node={surface.root} />
  {:else if placeholder}
    {@render placeholder()}
  {/if}
</div>
