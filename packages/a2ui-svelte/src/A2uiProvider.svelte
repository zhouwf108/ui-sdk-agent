<script lang="ts">
  import type { Snippet } from "svelte"
  import type { A2uiSurfaceStore, ComponentRegistry } from "@ui-sdk-a2ui/core"
  import { provideA2ui } from "./context"

  interface Props {
    store: A2uiSurfaceStore
    registry: ComponentRegistry
    renderText?: (text: string) => unknown
    children?: Snippet
  }

  let { store, registry, renderText, children }: Props = $props()

  // `setContext` 只能在初始化期间调用；SSR 走同一段代码，不需要浏览器 API。
  // store / registry 在渲染器生命周期内不会替换，这里刻意只取初值。
  // svelte-ignore state_referenced_locally
  provideA2ui({ store, registry, renderText })
</script>

<!--
  渲染器的上下文入口，对应 React 版的 `<a2ui.Provider>`：

  ```svelte
  <A2uiProvider store={a2ui.store} registry={a2ui.registry}>
    <A2uiSurface surfaceId="main" />
  </A2uiProvider>
  ```
-->
{@render children?.()}
