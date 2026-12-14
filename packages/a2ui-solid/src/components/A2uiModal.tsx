import { createSignal, Show } from "solid-js"
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from "@ui-sdk/solid/dialog"
import { ComponentHost } from "../ComponentHost"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * ui-sdk `Dialog`；`trigger` 子树是触发器，`content` 是弹窗正文。
 *
 * 打开状态是本地视图状态：协议里 `Modal` 只有 `trigger` / `content`，没有 `open`，
 * 也不该为此往 dataModel 里塞字段。关闭交给 `Dialog` 自己的 Escape / 背景点击 / 关闭按钮。
 */
export function A2uiModal(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const [open, setOpen] = createSignal(false)

  return (
    <Dialog open={open()} onOpenChange={(next) => setOpen(next)}>
      {/*
        点 `trigger` 子树的任何位置都算打开：协议只写「与 trigger 交互（例如一个按钮）」，
        不保证 agent 一定用可点击部件；因此不在外层再造 `role="button"`。
      */}
      <span
        {...view.dataAttrs()}
        style={view.weightStyle()}
        data-a2ui-part="trigger"
        onClick={() => setOpen(true)}
      >
        <Show when={view.child("trigger")}>{(trigger) => <ComponentHost node={trigger()} />}</Show>
      </span>

      <DialogBackdrop />
      <DialogContent {...view.ariaAttrs()}>
        <DialogClose aria-label="Close" data-a2ui-part="close">
          <span aria-hidden="true">×</span>
        </DialogClose>
        <Show when={view.child("content")}>{(content) => <ComponentHost node={content()} />}</Show>
      </DialogContent>
    </Dialog>
  )
}
