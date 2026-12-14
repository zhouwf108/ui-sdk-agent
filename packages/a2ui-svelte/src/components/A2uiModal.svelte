<script lang="ts">
  import { Dialog, DialogBackdrop, DialogClose, DialogContent } from "@ui-sdk/svelte/dialog"
  import type { ComponentNode } from "@ui-sdk-a2ui/core"
  import ComponentHost from "../ComponentHost.svelte"
  import { styleOf, useA2uiNode } from "../reactive.svelte"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const trigger = $derived(view.child("trigger"))
  const content = $derived(view.child("content"))

  /**
   * 打开状态是本地视图状态：协议里 `Modal` 只有 `trigger` / `content`，没有 `open`，
   * 也不该为此往 dataModel 里塞字段。关闭交给 `Dialog` 自己的 Escape / 背景点击 / 关闭按钮。
   */
  let open = $state(false)
</script>

<!-- ui-sdk `Dialog`；`trigger` 子树是触发器，`content` 是弹窗正文。 -->
<Dialog open={open} onOpenChange={(next) => (open = next)}>
  <!--
    点 `trigger` 子树的任何位置都算打开：协议只写「与 trigger 交互（例如一个按钮）」，
    不保证 agent 一定用可点击部件；因此不在外层再造 `role="button"`，
    真正可聚焦、可回车激活的仍是里面那个 A2UI 部件。
  -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <span
    {...view.dataAttrs}
    style={styleOf(view.weightStyle)}
    data-a2ui-part="trigger"
    onclick={() => (open = true)}
  >
    {#if trigger}<ComponentHost node={trigger} />{/if}
  </span>

  <DialogBackdrop />
  <DialogContent {...view.ariaAttrs}>
    <DialogClose aria-label="Close" data-a2ui-part="close">
      <span aria-hidden="true">&times;</span>
    </DialogClose>
    {#if content}<ComponentHost node={content} />{/if}
  </DialogContent>
</Dialog>
