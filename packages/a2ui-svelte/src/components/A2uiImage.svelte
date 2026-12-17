<script lang="ts">
  import {
    mediaFallbackStateOf,
    safeMediaUrl,
    stringProp,
    type A2uiMediaStatus,
    type ComponentNode,
  } from "@ui-sdk-a2ui/core"
  import { getA2uiContext } from "../context"
  import { imageVariantStyle } from "../layout"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const { renderMediaFallback } = getA2uiContext()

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
  /** `variant` 是协议字段（icon / avatar / smallFeature / ...），不给尺寸就只有满宽大图。 */
  const imageStyle = $derived<A2uiStyle>({
    ...(view.weightStyle ?? {}),
    maxWidth: "100%",
    objectFit: fit,
    ...imageVariantStyle(variant),
  })

  /** 只有加载中和失败会问宿主兜底；`loaded` 之后不再调用钩子。 */
  let status = $state<A2uiMediaStatus>("loading")
  const fallbackState = $derived(mediaFallbackStateOf(node, view.values, status, "mediumFeature"))
  const fallback = $derived(
    renderMediaFallback && fallbackState ? { render: renderMediaFallback, state: fallbackState } : null,
  )
</script>

<!-- 原生 `img`：URL 走白名单，`description` 就是 alt。 -->
{#if src}
  <!--
    有兜底时 `<img>` 只是 `hidden`，不卸载：只有挂在文档里的元素才会派发 load / error。
  -->
  <img
    {...view.attrs}
    {src}
    alt={description}
    data-a2ui-variant={variant}
    hidden={fallback !== null}
    style={styleOf(imageStyle)}
    onload={() => (status = "loaded")}
    onerror={() => (status = "error")}
  />
  {#if fallback}{@render fallback.render(fallback.state)}{/if}
{:else}
  <span data-a2ui-invalid-media="" hidden></span>
{/if}
