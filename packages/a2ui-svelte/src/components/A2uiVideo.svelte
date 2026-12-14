<script lang="ts">
  import { safeMediaUrl, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const src = $derived(safeMediaUrl(view.values.url))
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  const poster = $derived(safeMediaUrl(view.values.posterUrl))
  const videoStyle = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), maxWidth: "100%" })
</script>

<!-- 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。 -->
{#if src}
  <video {...view.attrs} {src} {poster} controls preload="metadata" playsinline style={styleOf(videoStyle)}></video>
{:else}
  <span data-a2ui-invalid-media="" hidden></span>
{/if}
