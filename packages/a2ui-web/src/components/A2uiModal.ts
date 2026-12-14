import type { UiDialogElement } from "@ui-sdk/web/events"
import { applyAttrs, applyStyle, setHidden, uiElement } from "../dom"
import { eventValue } from "../inputs"
import type { A2uiComponentRenderer } from "../types"

/**
 * ui-sdk `Dialog`；`trigger` 子树是触发器，`content` 是弹窗正文。
 *
 * 打开状态是本地视图状态：协议里 `Modal` 只有 `trigger` / `content`，没有 `open`，
 * 也不该为此往 dataModel 里塞字段。关闭交给 `Dialog` 自己的 Escape / 背景点击 / 关闭按钮，
 * `openchange` 把结果同步回本地状态。
 *
 * `data-a2ui-component` 落在 trigger 的包装元素上（与 React 版一致）：
 * 点 trigger 子树的任何位置都算打开，协议只写「与 trigger 交互（例如一个按钮）」，
 * 不保证 agent 一定用可点击部件，因此不在外层再造 `role="button"`。
 */
export const A2uiModal: A2uiComponentRenderer = (ctx) => {
  const dialog = uiElement<UiDialogElement>("ui-dialog")

  const trigger = document.createElement("span")
  trigger.setAttribute("data-a2ui-part", "trigger")

  const backdrop = uiElement("ui-dialog-backdrop")
  const content = uiElement("ui-dialog-content")

  const close = uiElement("ui-dialog-close", { "aria-label": "Close", "data-a2ui-part": "close" })
  const closeButton = document.createElement("button")
  closeButton.type = "button"
  closeButton.setAttribute("aria-label", "Close")
  const cross = document.createElement("span")
  cross.setAttribute("aria-hidden", "true")
  cross.textContent = "×"
  closeButton.append(cross)
  close.append(closeButton)
  content.append(close)

  dialog.append(trigger, backdrop, content)

  let open = false
  const sync = (): void => {
    setHidden(backdrop, !open)
    setHidden(content, !open)
    if (dialog.open !== open) dialog.open = open
  }
  sync()

  trigger.addEventListener("click", () => {
    open = true
    sync()
  })

  dialog.addEventListener("openchange", (event) => {
    const next = eventValue(event) === true
    if (next === open) return
    open = next
    sync()
  })

  // 卸载时先关掉：内容会被 portal 到 document.body，直接删掉 <ui-dialog> 会把浮层留在页面上。
  ctx.cleanup(() => {
    dialog.open = false
  })

  ctx.watch((view) => {
    applyAttrs(trigger, { ...view.dataAttrs, "data-a2ui-part": "trigger" })
    applyStyle(trigger, view.weightStyle)
    applyAttrs(content, view.ariaAttrs)
    sync()
    ctx.renderChild(trigger, "trigger")
    ctx.renderChild(content, "content")
  })

  return dialog
}
