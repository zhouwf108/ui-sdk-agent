<script lang="ts">
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import { getA2uiContext } from "../context"
  import { captionStyle } from "../layout"
  import { styleOf, useA2uiNode } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const { renderText } = getA2uiContext()

  const text = $derived.by(() => {
    const raw = view.values.text
    return raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  })
  const variant = $derived(view.values.variant === "caption" ? "caption" : "body")

  /** `caption` 是协议里唯一"弱化"语义：字号跟底座小字同档，颜色取次要文字色。 */
  const caption = $derived(variant === "caption" ? captionStyle() : undefined)
</script>

<!-- 纯文本；排版归宿主，这里只区分正文与说明文字。 -->
<span
  {...view.dataAttrs}
  {...view.ariaAttrs}
  data-variant={variant}
  style={styleOf({ ...view.weightStyle, ...caption })}
>
  {#if renderText}{@render renderText(text)}{:else}{text}{/if}
</span>
