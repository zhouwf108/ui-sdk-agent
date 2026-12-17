<script lang="ts">
  import {
    mediaFallbackStateOf,
    safeMediaUrl,
    stringProp,
    type A2uiMediaStatus,
    type ComponentNode,
  } from "@ui-sdk-a2ui/core"
  import { getA2uiContext } from "../context"
  import { captionStyle } from "../layout"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const { renderMediaFallback } = getA2uiContext()

  const src = $derived(safeMediaUrl(view.values.url))
  const description = $derived(stringProp(view.values, "description"))
  const audioAttrs = $derived(
    view.ariaAttrs["aria-label"] || !description ? view.ariaAttrs : { ...view.ariaAttrs, "aria-label": description },
  )
  const audioStyle = $derived<A2uiStyle>({
    ...(view.weightStyle ?? {}),
    display: "flex",
    flexDirection: "column",
    gap: "0.25rem",
  })

  /** 只有加载中和失败会问宿主兜底；`loaded` 之后不再调用钩子。 */
  let status = $state<A2uiMediaStatus>("loading")
  const fallbackState = $derived(mediaFallbackStateOf(node, view.values, status))
  const fallback = $derived(
    renderMediaFallback && fallbackState ? { render: renderMediaFallback, state: fallbackState } : null,
  )
</script>

<!-- 原生 `audio`；描述既是可见标题，也是播放器的可访问名。 -->
{#if src}
  <div {...view.dataAttrs} style={styleOf(audioStyle)}>
    {#if description}<span data-a2ui-audio-description="" style={styleOf(captionStyle())}>{description}</span>{/if}
    <audio
      {...audioAttrs}
      {src}
      controls
      preload="metadata"
      hidden={fallback !== null}
      onloadedmetadata={() => (status = "loaded")}
      onerror={() => (status = "error")}
    ></audio>
    {#if fallback}{@render fallback.render(fallback.state)}{/if}
  </div>
{:else}
  <span data-a2ui-invalid-media="" hidden></span>
{/if}
