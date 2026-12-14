<script lang="ts">
  import { safeMediaUrl, stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const FIT: Record<string, string> = {
    contain: "contain",
    cover: "cover",
    fill: "fill",
    none: "none",
    scaleDown: "scale-down",
  }

  const src = $derived(safeMediaUrl(view.values.url))
  const description = $derived(stringProp(view.values, "description"))
  const variant = $derived(stringProp(view.values, "variant", "mediumFeature"))
  const fit = $derived(FIT[stringProp(view.values, "fit", "fill")] ?? "fill")
  const imageStyle = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), maxWidth: "100%", objectFit: fit })
</script>

<!-- 原生 `img`：URL 走白名单，`description` 就是 alt。 -->
{#if src}
  <img {...view.attrs} {src} alt={description} data-a2ui-variant={variant} style={styleOf(imageStyle)} />
{:else}
  <span data-a2ui-invalid-media="" hidden></span>
{/if}
