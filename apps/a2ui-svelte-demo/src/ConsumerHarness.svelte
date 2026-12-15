<script lang="ts">
  import type { A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/svelte"
  import { A2uiProvider, A2uiSurface } from "@ui-sdk-a2ui/svelte"
  import { demoSurfaces } from "./demo/surfaces"

  /**
   * 消费者视角的最小宿主：只做两件事 —— 注入渲染器上下文、挂上四块 surface。
   *
   * 与 README 里的接入示例一致，测试用它来证明「包 + demo 的 Vite 配置」能一起工作。
   */
  let { store, registry }: { store: A2uiSurfaceStore; registry: ComponentRegistry } = $props()
</script>

<A2uiProvider {store} {registry}>
  {#each demoSurfaces as surface (surface.id)}
    <A2uiSurface surfaceId={surface.id} />
  {/each}
</A2uiProvider>
