import { useState } from "react"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { captionStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 原生 `audio`；描述既是可见标题，也是播放器的可访问名。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管（描述标题仍然保留）。
 */
export function A2uiAudioPlayer({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle } = useA2uiNode(node)
  const { renderMediaFallback } = useA2uiContext()
  const [status, setStatus] = useState<A2uiMediaStatus>("loading")

  const src = safeMediaUrl(values.url)
  const description = stringProp(values, "description")
  const audioAttrs = ariaAttrs["aria-label"] || !description ? ariaAttrs : { ...ariaAttrs, "aria-label": description }
  const fallbackState = mediaFallbackStateOf(node, values, status)
  const fallback = renderMediaFallback && fallbackState ? renderMediaFallback(fallbackState) : null

  if (!src) return <span data-a2ui-invalid-media="" hidden />

  return (
    <div {...dataAttrs} style={{ ...weightStyle, display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      {description ? (
        <span data-a2ui-audio-description="" style={captionStyle()}>
          {description}
        </span>
      ) : null}
      <audio
        {...audioAttrs}
        src={src}
        controls
        preload="metadata"
        hidden={fallback != null}
        onLoadedMetadata={() => setStatus("loaded")}
        onError={() => setStatus("error")}
      />
      {fallback}
    </div>
  )
}
