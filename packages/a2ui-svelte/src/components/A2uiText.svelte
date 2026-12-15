<script lang="ts">
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import { getA2uiContext } from "../context"
  import { styleOf, useA2uiNode } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const { renderText } = getA2uiContext()

  const text = $derived.by(() => {
    const raw = view.values.text
    return raw == null ? "" : typeof raw === "string" ? raw : String(raw)
  })
  const variant = $derived(view.values.variant === "caption" ? "caption" : "body")
</script>

<!-- 纯文本；排版归宿主，这里只区分正文与说明文字。 -->
<span {...view.dataAttrs} {...view.ariaAttrs} data-variant={variant} style={styleOf(view.weightStyle)}>
  {#if renderText}{@render renderText(text)}{:else}{text}{/if}
</span>
