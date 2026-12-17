import type { UiButtonElement } from "@ui-sdk/web/events"
import { buttonStyle } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, uiElement } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/**
 * ui-sdk `Button` 驱动 A2UI 的 action；动作闭包的 Promise 交给部件的 `waitUntil`，
 * 按钮自动进入 pending 状态（与 React 版把 Promise 从 onClick 返回等价）。
 */
export const A2uiButton: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiButtonElement>("ui-button")
  const button = document.createElement("button")
  button.type = "button"
  /**
   * 按钮的前景色由部件决定（primary 是深底浅字），标签必须跟着走：
   * `display: contents` 保证这层包装不改变原有布局（不新增一个 flex item）。
   */
  const label = document.createElement("span")
  label.setAttribute("data-a2ui-part", "label")
  label.style.display = "contents"
  label.style.color = "inherit"
  button.append(label)
  root.append(button)

  root.addEventListener("action", (event) => {
    const action = ctx.values.action
    if (typeof action !== "function") return
    const result = (action as () => unknown)()
    if (!isThenable(result)) return
    // `waitUntil()` 只在事件派发期间可用，必须在同步栈里调用。
    const detail = (event as CustomEvent<{ waitUntil?: (promise: Promise<unknown>) => void }>).detail
    detail?.waitUntil?.(result)
  })

  ctx.watch((view) => {
    const variant = String(view.values.variant ?? "default")

    applyAttrs(root, view.dataAttrs)
    // aria 落在真正的控件上：`<ui-button>` 只是 display:contents 包装。
    applyAttrs(button, view.ariaAttrs)

    /**
     * A2UI 的三个 variant → web.css 认识的 data-variant；默认样式不加标记。
     *
     * `data-variant` 必须写在真正的 `<button>` 上：`<ui-button>` 是 display:contents
     * 包装，web.css 的 `[data-slot="button"][data-variant="solid"]` 只匹配内部控件。
     * 写在宿主上不会报错，只会静默地保持默认背景色。
     */
    root.dataset.a2uiVariant = variant
    if (variant === "primary") button.dataset.variant = "solid"
    else if (variant === "borderless") button.dataset.variant = "ghost"
    else button.removeAttribute("data-variant")

    /**
     * `borderless` 的最小几何必须写在真正的 `<button>` 上：ui-sdk 没有 `ghost` 变体，
     * 只在宿主包装上写样式不会影响控件的底色与内边距。
     */
    applyStyle(button, buttonStyle(variant))

    applyStyle(root, view.weightStyle)
    ctx.renderChild(label)
  })

  return root
}

function isThenable(value: unknown): value is Promise<unknown> {
  return typeof (value as { then?: unknown } | null)?.then === "function"
}
