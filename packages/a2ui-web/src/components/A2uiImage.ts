import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, setHidden } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/** A2UI `fit` → CSS `object-fit`。 */
const FIT: Record<string, string> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

/**
 * 原生 `img`：URL 走白名单，`description` 就是 alt。
 *
 * URL 非法时保留 `<img>` 根节点并隐藏（渲染函数必须返回稳定元素），
 * 用 `data-a2ui-invalid-media` 标记，宿主仍可据此提示。
 */
export const A2uiImage: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("img")

  ctx.watch((view) => {
    const src = safeMediaUrl(view.values.url)
    const description = stringProp(view.values, "description")
    const variant = stringProp(view.values, "variant", "mediumFeature")
    const fit = FIT[stringProp(view.values, "fit", "fill")] ?? "fill"

    applyAttrs(root, src ? view.attrs : { ...view.attrs, "data-a2ui-invalid-media": "" })
    root.dataset.a2uiVariant = variant
    root.alt = description
    if (src) root.src = src
    else root.removeAttribute("src")
    setHidden(root, !src)
    applyStyle(root, { ...view.weightStyle, maxWidth: "100%", objectFit: fit })
  })

  return root
}
