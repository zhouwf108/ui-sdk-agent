import { safeMediaUrl, videoStyle } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, setHidden } from "../dom"
import { bindMediaFallback } from "../mediaFallback"
import type { A2uiComponentContext, A2uiComponentRenderer } from "../types"

/**
 * 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。
 *
 * 根节点是稳定的 `<span>`，里面放 `<video>`：宿主配了 `renderMediaFallback` 时，
 * 加载中与失败由兜底节点接管，`<video>` 仍然留在树里（只是 `hidden`），
 * 否则拿不到 `loadedmetadata` / `error` 事件。
 */
export const A2uiVideo: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("span")
  const video = document.createElement("video")
  video.controls = true
  video.preload = "metadata"
  video.playsInline = true
  root.append(video)

  const fallback = bindMediaFallback(ctx, root)
  let status: A2uiMediaStatus = "loading"
  let currentSrc: string | undefined

  function update(view: A2uiComponentContext): void {
    const src = safeMediaUrl(view.values.url)
    // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
    const poster = safeMediaUrl(view.values.posterUrl)

    applyAttrs(root, src ? view.attrs : { ...view.attrs, "data-a2ui-invalid-media": "" })

    if (src !== currentSrc) {
      currentSrc = src
      status = "loading"
      if (src) video.src = src
      else video.removeAttribute("src")
    }
    if (poster) video.poster = poster
    else video.removeAttribute("poster")

    let takenOver = false
    if (src) takenOver = fallback.sync(status)
    else fallback.destroy()

    setHidden(root, !src)
    setHidden(video, takenOver || !src)
    applyStyle(root, view.weightStyle)
    // `<video>` 默认是 inline 元素：不撑满容器时比容器窄，还在基线上留一条缝。
    applyStyle(video, videoStyle())
  }

  const onLoaded = (): void => {
    status = "loaded"
    update(ctx)
  }
  const onError = (): void => {
    status = "error"
    update(ctx)
  }
  video.addEventListener("loadedmetadata", onLoaded)
  video.addEventListener("error", onError)
  ctx.cleanup(() => {
    video.removeEventListener("loadedmetadata", onLoaded)
    video.removeEventListener("error", onError)
  })

  ctx.watch(update)
  return root
}
