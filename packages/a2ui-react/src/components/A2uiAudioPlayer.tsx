import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 原生 `audio`；描述既是可见标题，也是播放器的可访问名。 */
export function A2uiAudioPlayer({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(node)

  const src = safeMediaUrl(values.url)
  if (!src) return <span data-a2ui-invalid-media="" hidden />

  const description = stringProp(values, "description")
  const audioAttrs = ariaAttrs["aria-label"] || !description ? ariaAttrs : { ...ariaAttrs, "aria-label": description }

  return (
    <div {...dataAttrs} style={{ ...weightStyle, display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      {description ? <span data-a2ui-audio-description="">{description}</span> : null}
      <audio {...audioAttrs} src={src} controls preload="metadata" />
    </div>
  )
}
