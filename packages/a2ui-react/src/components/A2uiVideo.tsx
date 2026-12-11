import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。 */
export function A2uiVideo({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)

  const src = safeMediaUrl(values.url)
  if (!src) return <span data-a2ui-invalid-media="" hidden />

  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  const poster = safeMediaUrl(values.posterUrl)

  return (
    <video
      {...attrs}
      src={src}
      poster={poster}
      controls
      preload="metadata"
      playsInline
      style={{ ...weightStyle, maxWidth: "100%" }}
    />
  )
}
