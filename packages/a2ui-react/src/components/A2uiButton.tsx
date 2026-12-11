import { Button } from "@ui-sdk/react/button"
import { ComponentHost } from "../ComponentHost"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** ui-sdk `Button` 驱动 A2UI 的 action；动作闭包的 Promise 直接交回部件，按钮自动 pending。 */
export function A2uiButton({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle, child } = useA2uiNode(node)

  const label = child()
  const variant = String(values.variant ?? "default")

  /** A2UI 的三个 variant → web.css 认识的 data-variant；默认样式不加标记。 */
  const variantAttrs: Record<string, string> = { "data-a2ui-variant": variant }
  if (variant === "primary") variantAttrs["data-variant"] = "solid"
  else if (variant === "borderless") variantAttrs["data-variant"] = "ghost"

  function handleClick() {
    const action = values.action
    if (typeof action !== "function") return
    return (action as () => unknown)()
  }

  return (
    <Button {...(attrs as Record<string, string>)} {...variantAttrs} style={weightStyle} onClick={handleClick}>
      {/*
        按钮的前景色由部件决定（primary 是深底浅字），标签必须跟着走：
        `display: contents` 保证这层包装不改变原有布局（不新增一个 flex item）。
      */}
      {label ? (
        <span data-a2ui-part="label" style={{ display: "contents", color: "inherit" }}>
          <ComponentHost node={label} />
        </span>
      ) : null}
    </Button>
  )
}
