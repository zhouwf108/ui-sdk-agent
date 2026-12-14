<script lang="ts">
  import { MAX_RENDER_DEPTH, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { getA2uiContext, getA2uiDepth, provideA2uiDepth } from "./context"
  import type { A2uiComponent } from "./types"

  let { node }: { node: ComponentNode } = $props()

  const { registry } = getA2uiContext()
  const depth = getA2uiDepth()

  // 先读自己的深度，再把 +1 提供给子树（setContext 只影响子组件，不影响本组件）。
  provideA2uiDepth(depth + 1)

  const definition = $derived(node.state === "resolved" ? registry.get(node.type) : undefined)
</script>

<!--
  递归下钻的唯一入口：按节点状态决定渲染、跳过还是占位。

  注册表里没有的名字按 `unknown-type` 处理：不渲染，但保留占位，
  不会让兄弟节点一起失败 —— 自定义 catalog 的组件尚未注册时就是这种情况。
-->
{#if node.state === "unknown-type"}
  <span data-a2ui-unknown="" data-a2ui-type={node.type} hidden></span>
{:else if depth >= MAX_RENDER_DEPTH}
  <!-- pending / cyclic / 超深：保持占位，不打断兄弟节点 -->
  <span data-a2ui-too-deep="" hidden></span>
{:else if definition}
  {@const Component = definition.component as A2uiComponent}
  <Component {node} />
{/if}
