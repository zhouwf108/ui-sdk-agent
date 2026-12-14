import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { applyAttrs, applyStyle, setHidden } from "../dom"
import type { A2uiComponentRenderer } from "../types"

/** 原生 `audio`；描述既是可见标题，也是播放器的可访问名。 */
export const A2uiAudioPlayer: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")
  const description = document.createElement("span")
  description.setAttribute("data-a2ui-audio-description", "")
  const audio = document.createElement("audio")
  audio.controls = true
  audio.preload = "metadata"
  root.append(description, audio)

  ctx.watch((view) => {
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

    if (src) audio.src = src
    else audio.removeAttribute("src")
    setHidden(audio, !src)
    setHidden(root, !src)

    applyStyle(root, {
      ...view.weightStyle,
      display: "flex",
      flexDirection: "column",
      gap: "0.25rem",
    })
  })

  return root
}
