<script lang="ts">
  import { mediaFallbackStateOf, safeMediaUrl, type A2uiMediaStatus, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { getA2uiContext } from "../context"
  import { videoStyle as videoStyleOf } from "../layout"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const { renderMediaFallback } = getA2uiContext()

  const src = $derived(safeMediaUrl(view.values.url))
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  const poster = $derived(safeMediaUrl(view.values.posterUrl))
  /** `<video>` 默认是 inline 元素：不撑满容器时比容器窄，还在基线上留一条缝。 */
  const videoStyle = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), ...videoStyleOf() })

  /** 只有加载中和失败会问宿主兜底；`loaded` 之后不再调用钩子。 */
  let status = $state<A2uiMediaStatus>("loading")
  const fallbackState = $derived(mediaFallbackStateOf(node, view.values, status))
  const fallback = $derived(
    renderMediaFallback && fallbackState ? { render: renderMediaFallback, state: fallbackState } : null,
  )
</script>

<!-- 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。 -->
{#if src}
  <video
    {...view.attrs}
    {src}
    {poster}
    controls
    preload="metadata"
    playsinline
    hidden={fallback !== null}
    style={styleOf(videoStyle)}
    onloadedmetadata={() => (status = "loaded")}
    onerror={() => (status = "error")}
  ></video>
  {#if fallback}{@render fallback.render(fallback.state)}{/if}
{:else}
  <span data-a2ui-invalid-media="" hidden></span>
{/if}
