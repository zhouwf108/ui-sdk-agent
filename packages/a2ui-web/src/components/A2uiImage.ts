import { safeMediaUrl, stringProp, imageVariantStyle } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, setHidden } from "../dom"
import { bindMediaFallback } from "../mediaFallback"
import type { A2uiComponentContext, A2uiComponentRenderer } from "../types"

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
 * 根节点是稳定的 `<span>`，里面放 `<img>`：宿主配了 `renderMediaFallback` 时，
 * 加载中与失败由兜底节点接管，`<img>` 仍然留在树里（只是 `hidden`），
 * 否则拿不到 `load` / `error` 事件。
 *
 * URL 非法时保留根节点并隐藏，用 `data-a2ui-invalid-media` 标记，宿主仍可据此提示。
 */
export const A2uiImage: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("span")
  const img = document.createElement("img")
  root.append(img)

  const fallback = bindMediaFallback(ctx, root)
  let status: A2uiMediaStatus = "loading"
  let currentSrc: string | undefined

  function update(view: A2uiComponentContext): void {
    const src = safeMediaUrl(view.values.url)
    const description = stringProp(view.values, "description")
    const variant = stringProp(view.values, "variant", "mediumFeature")
    const fit = FIT[stringProp(view.values, "fit", "fill")] ?? "fill"

    applyAttrs(root, src ? view.attrs : { ...view.attrs, "data-a2ui-invalid-media": "" })
    img.dataset.a2uiVariant = variant
    img.alt = description

    // URL 变了就回到 loading：旧的 load / error 事件不再代表当前资源。
    if (src !== currentSrc) {
      currentSrc = src
      status = "loading"
      if (src) img.src = src
      else img.removeAttribute("src")
    }

    let takenOver = false
    if (src) takenOver = fallback.sync(status, "mediumFeature")
    else fallback.destroy()

    setHidden(root, !src)
    setHidden(img, takenOver || !src)
    applyStyle(root, view.weightStyle)
    // `variant` 是协议字段（icon / avatar / smallFeature / ...），不给尺寸就只有满宽大图。
    applyStyle(img, { maxWidth: "100%", objectFit: fit, ...imageVariantStyle(variant) })
  }

  const onLoad = (): void => {
    status = "loaded"
    update(ctx)
  }
  const onError = (): void => {
    status = "error"
    update(ctx)
  }
  img.addEventListener("load", onLoad)
  img.addEventListener("error", onError)
  ctx.cleanup(() => {
    img.removeEventListener("load", onLoad)
    img.removeEventListener("error", onError)
  })

  ctx.watch(update)
  return root
}
