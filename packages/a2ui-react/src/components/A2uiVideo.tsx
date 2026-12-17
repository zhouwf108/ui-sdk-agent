import { useState } from "react"
import { mediaFallbackStateOf, safeMediaUrl } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { videoStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管；
 * `<video>` 仍然挂在树里（只是 `hidden`），否则拿不到 `loadedmetadata` / `error`。
 */
export function A2uiVideo({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)
  const { renderMediaFallback } = useA2uiContext()
  const [status, setStatus] = useState<A2uiMediaStatus>("loading")

  const src = safeMediaUrl(values.url)
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  const poster = safeMediaUrl(values.posterUrl)
  const fallbackState = mediaFallbackStateOf(node, values, status)
  const fallback = renderMediaFallback && fallbackState ? renderMediaFallback(fallbackState) : null

  if (!src) return <span data-a2ui-invalid-media="" hidden />

  /** `<video>` 默认是 inline 元素：不撑满容器时比容器窄，还在基线上留一条缝。 */
  const video = videoStyle()

  return (
    <>
      <video
        {...attrs}
        src={src}
        poster={poster}
        controls
        preload="metadata"
        playsInline
        hidden={fallback != null}
        style={{ ...weightStyle, ...video }}
        onLoadedMetadata={() => setStatus("loaded")}
        onError={() => setStatus("error")}
      />
      {fallback}
    </>
  )
}
