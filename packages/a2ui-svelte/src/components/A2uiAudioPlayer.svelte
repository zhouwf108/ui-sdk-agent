<script lang="ts">
  import { safeMediaUrl, stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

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
</script>

<!-- 原生 `audio`；描述既是可见标题，也是播放器的可访问名。 -->
{#if src}
  <div {...view.dataAttrs} style={styleOf(audioStyle)}>
    {#if description}<span data-a2ui-audio-description="">{description}</span>{/if}
    <audio {...audioAttrs} {src} controls preload="metadata"></audio>
  </div>
{:else}
  <span data-a2ui-invalid-media="" hidden></span>
{/if}
