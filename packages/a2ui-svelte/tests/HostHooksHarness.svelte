<script lang="ts">
  import type { A2uiSurfaceStore, ComponentRegistry, A2uiMediaFallbackState } from "@ui-sdk-a2ui/core"
  import A2uiProvider from "../src/A2uiProvider.svelte"
  import A2uiSurface from "../src/A2uiSurface.svelte"

  let { store, registry }: { store: A2uiSurfaceStore; registry: ComponentRegistry } = $props()
</script>

{#snippet md(text: string)}<strong data-test-host-text>{text}</strong>{/snippet}
{#snippet fallback(state: A2uiMediaFallbackState)}<em data-test-fallback={state.status}>{state.status}</em>{/snippet}

<A2uiProvider {store} {registry} renderText={md} renderMediaFallback={fallback}>
  <A2uiSurface surfaceId="main" />
</A2uiProvider>
