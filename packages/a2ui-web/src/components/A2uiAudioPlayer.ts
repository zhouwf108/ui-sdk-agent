import { captionStyle, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, mergeStyle, setHidden } from "../dom"
import { bindMediaFallback } from "../mediaFallback"
import type { A2uiComponentContext, A2uiComponentRenderer } from "../types"

/**
 * 原生 `audio`；描述既是可见标题，也是播放器的可访问名。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由兜底节点接管（描述标题仍然保留），
 * `<audio>` 仍然留在树里（只是 `hidden`），否则拿不到 `loadedmetadata` / `error` 事件。
 */
export const A2uiAudioPlayer: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")
  const description = document.createElement("span")
  description.setAttribute("data-a2ui-audio-description", "")
  const audio = document.createElement("audio")
  audio.controls = true
  audio.preload = "metadata"
  root.append(description, audio)

  const fallback = bindMediaFallback(ctx, root)
  let status: A2uiMediaStatus = "loading"
  let currentSrc: string | undefined

  function update(view: A2uiComponentContext): void {
    const src = safeMediaUrl(view.values.url)
    const text = stringProp(view.values, "description")
    const ariaAttrs = view.ariaAttrs

    // 标题是可见文本，不是可访问名的替代：有描述、且 agent 没自己写 label 时用它。
    const audioAttrs =
      ariaAttrs["aria-label"] || !text ? ariaAttrs : { ...ariaAttrs, "aria-label": text }

    applyAttrs(root, src ? view.dataAttrs : { ...view.dataAttrs, "data-a2ui-invalid-media": "" })
    applyAttrs(audio, audioAttrs)

    description.textContent = text
    setHidden(description, !text)
    // 描述是次要文字：跟 `Text` 的 `caption` 同一档。
    mergeStyle(description, captionStyle())

    if (src !== currentSrc) {
      currentSrc = src
      status = "loading"
      if (src) audio.src = src
      else audio.removeAttribute("src")
    }

    let takenOver = false
    if (src) takenOver = fallback.sync(status)
    else fallback.destroy()

    setHidden(audio, takenOver || !src)
    setHidden(root, !src)

    applyStyle(root, {
      ...view.weightStyle,
      display: "flex",
      flexDirection: "column",
      gap: "0.25rem",
    })
  }

  const onLoaded = (): void => {
    status = "loaded"
    update(ctx)
  }
  const onError = (): void => {
    status = "error"
    update(ctx)
  }
  audio.addEventListener("loadedmetadata", onLoaded)
  audio.addEventListener("error", onError)
  ctx.cleanup(() => {
    audio.removeEventListener("loadedmetadata", onLoaded)
    audio.removeEventListener("error", onError)
  })

  ctx.watch(update)
  return root
}
