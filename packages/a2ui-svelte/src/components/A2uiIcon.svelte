<script lang="ts">
  import { iconPathOf, isIconName, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode, type A2uiStyle } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const path = $derived(iconPathOf(view.values.name))
  const custom = $derived(!isIconName(view.values.name))
  /** 有可访问名时是 `img`，否则按装饰性图标对 AT 隐藏。 */
  const labelled = $derived(typeof view.ariaAttrs["aria-label"] === "string")
  const iconStyle = $derived<A2uiStyle>({ ...(view.weightStyle ?? {}), flexShrink: 0 })
</script>

<!-- 内置枚举画描边路径；agent 直传的 `svgPath` 是填充式，两者不能混用同一套属性。 -->
{#if path}
  <svg
    {...view.attrs}
    viewBox="0 0 24 24"
    role={labelled ? "img" : undefined}
    aria-hidden={labelled ? undefined : "true"}
    focusable="false"
    fill={custom ? "currentColor" : "none"}
    stroke={custom ? undefined : "currentColor"}
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    width="1em"
    height="1em"
    style={styleOf(iconStyle)}
  >
    <path d={path} />
  </svg>
{:else}
  <span data-a2ui-invalid-icon="" hidden></span>
{/if}
