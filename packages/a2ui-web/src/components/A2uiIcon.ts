import { iconPathOf, isIconName } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, setHidden } from "../dom"
import type { A2uiComponentRenderer } from "../types"

const SVG_NS = "http://www.w3.org/2000/svg"

/**
 * 内置枚举画描边路径；agent 直传的 `svgPath` 是填充式，两者不能混用同一套属性。
 *
 * 图标名写错时保留 `<svg>` 根节点并隐藏，用 `data-a2ui-invalid-icon` 标记 ——
 * 渲染函数必须返回稳定元素，所以不会像 React 版那样换成另一个 `<span>`。
 */
export const A2uiIcon: A2uiComponentRenderer = (ctx) => {
  const root = document.createElementNS(SVG_NS, "svg")
  const path = document.createElementNS(SVG_NS, "path")
  root.append(path)

  ctx.watch((view) => {
    const name = view.values.name
    const d = iconPathOf(name)
    const custom = !isIconName(name)
    /** 有可访问名时是 `img`，否则按装饰性图标对 AT 隐藏。 */
    const labelled = typeof view.ariaAttrs["aria-label"] === "string"

    applyAttrs(root, d ? view.attrs : { ...view.attrs, "data-a2ui-invalid-icon": "" })

    root.setAttribute("viewBox", "0 0 24 24")
    root.setAttribute("focusable", "false")
    root.setAttribute("width", "1em")
    root.setAttribute("height", "1em")
    root.setAttribute("fill", custom ? "currentColor" : "none")
    if (custom) root.removeAttribute("stroke")
    else root.setAttribute("stroke", "currentColor")
    root.setAttribute("stroke-width", "2")
    root.setAttribute("stroke-linecap", "round")
    root.setAttribute("stroke-linejoin", "round")

    if (labelled) {
      root.setAttribute("role", "img")
      root.removeAttribute("aria-hidden")
    } else {
      root.removeAttribute("role")
      root.setAttribute("aria-hidden", "true")
    }

    path.setAttribute("d", d ?? "")
    setHidden(root, !d)
    applyStyle(root, { ...view.weightStyle, flexShrink: 0 })
  })

  return root
}
