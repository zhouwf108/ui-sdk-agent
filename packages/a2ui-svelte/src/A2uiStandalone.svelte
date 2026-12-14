<script lang="ts">
  import type { A2uiAction, A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"
  import A2uiProvider from "./A2uiProvider.svelte"
  import A2uiSurface from "./A2uiSurface.svelte"

  interface Props {
    store: A2uiSurfaceStore
    registry: ComponentRegistry
    surfaceId: string
    onAction?: (action: A2uiAction) => void
  }

  let { store, registry, surfaceId, onAction }: Props = $props()
</script>

<!--
  `createA2ui().mount()` 用的独立外壳：不依赖宿主的组件树，
  供微前端 / 纯 JS 页面把单个 surface 挂到任意元素上。
-->
<A2uiProvider {store} {registry}>
  <A2uiSurface {surfaceId} {onAction} />
</A2uiProvider>
