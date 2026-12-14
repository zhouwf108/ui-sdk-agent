<script lang="ts">
  import { Separator } from "@ui-sdk/svelte/separator"
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const orientation = $derived(view.values.axis === "vertical" ? "vertical" : "horizontal")
  const lineStyle = $derived<A2uiStyle>(
    orientation === "vertical"
      ? { borderLeft: "1px solid currentColor", alignSelf: "stretch" }
      : { borderTop: "1px solid currentColor", width: "100%" },
  )
  const separatorStyle = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), ...lineStyle })
</script>

<!-- ui-sdk `Separator` 是 headless 的：给一条最小可见的线，视觉细节仍归宿主。 -->
<Separator {...view.attrs} {orientation} style={styleOf(separatorStyle)} />
