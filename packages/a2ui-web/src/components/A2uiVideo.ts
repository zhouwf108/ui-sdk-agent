import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, setHidden } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/** 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。 */
export const A2uiVideo: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("video")
  root.controls = true
  root.preload = "metadata"
  root.playsInline = true

  ctx.watch((view) => {
    const src = safeMediaUrl(view.values.url)
    // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
    const poster = safeMediaUrl(view.values.posterUrl)

    applyAttrs(root, src ? view.attrs : { ...view.attrs, "data-a2ui-invalid-media": "" })
    if (src) root.src = src
    else root.removeAttribute("src")
    if (poster) root.poster = poster
    else root.removeAttribute("poster")

    setHidden(root, !src)
    applyStyle(root, { ...view.weightStyle, maxWidth: "100%" })
  })

  return root
}
