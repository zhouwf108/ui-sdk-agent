import { useState } from "react"
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from "@ui-sdk/react/dialog"
import { ComponentHost } from "../ComponentHost"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * ui-sdk `Dialog`；`trigger` 子树是触发器，`content` 是弹窗正文。
 *
 * 打开状态是本地视图状态：协议里 `Modal` 只有 `trigger` / `content`，没有 `open`，
 * 也不该为此往 dataModel 里塞字段。关闭交给 `Dialog` 自己的 Escape / 背景点击 / 关闭按钮。
 */
export function A2uiModal({ node }: A2uiNodeProps) {
  const { dataAttrs, ariaAttrs, weightStyle, child } = useA2uiNode(node)

  const trigger = child("trigger")
  const content = child("content")
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/*
        点 `trigger` 子树的任何位置都算打开：协议只写「与 trigger 交互（例如一个按钮）」，
        不保证 agent 一定用可点击部件；因此不在外层再造 `role="button"`。
      */}
      <span {...dataAttrs} style={weightStyle} {...{ "data-a2ui-part": "trigger" }} onClick={() => setOpen(true)}>
        {trigger ? <ComponentHost node={trigger} /> : null}
      </span>

      <DialogBackdrop />
      <DialogContent {...(ariaAttrs as Record<string, string>)}>
        <DialogClose aria-label="Close" {...{ "data-a2ui-part": "close" }}>
          <span aria-hidden="true">&times;</span>
        </DialogClose>
        {content ? <ComponentHost node={content} /> : null}
      </DialogContent>
    </Dialog>
  )
}
