<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button"
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { buttonStyle } from "../layout"
  import { styleOf, useA2uiNode } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)
  const label = $derived(view.child())
  const variant = $derived(String(view.values.variant ?? "default"))

  /**
   * `borderless` 的最小几何由渲染器补（ui-sdk 没有 `ghost` 变体，写了等于没写）；
   * `default` / `primary` 一律交给部件。
   */
  const borderless = $derived(buttonStyle(variant))

  /** A2UI 的三个 variant → web.css 认识的 data-variant；默认样式不加标记。 */
  const variantAttrs = $derived<Record<string, string>>(
    variant === "primary"
      ? { "data-a2ui-variant": variant, "data-variant": "solid" }
      : variant === "borderless"
        ? { "data-a2ui-variant": variant, "data-variant": "ghost" }
        : { "data-a2ui-variant": variant },
  )

  /** 动作闭包的 Promise 直接交回部件，按钮自动 pending。 */
  function handleClick() {
    const action = view.values.action
    if (typeof action !== "function") return
    return (action as () => unknown)()
  }
</script>

<!-- ui-sdk `Button` 驱动 A2UI 的 action；动作闭包的 Promise 直接交回部件，按钮自动 pending。 -->
<Button
  {...view.attrs}
  {...variantAttrs}
  style={styleOf({ ...view.weightStyle, ...borderless })}
  onclick={handleClick}
>
  {#if label}
    <!--
      按钮的前景色由部件决定（primary 是深底浅字），标签必须跟着走：
      `display: contents` 保证这层包装不改变原有布局（不新增一个 flex item）。
    -->
    <span data-a2ui-part="label" style="display: contents; color: inherit">
      <ComponentHost node={label} />
    </span>
  {/if}
</Button>
