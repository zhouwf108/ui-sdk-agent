import { useState } from "react"
import type { CSSProperties } from "react"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { imageVariantStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

const FIT: Record<string, CSSProperties["objectFit"]> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

/**
 * 原生 `img`：URL 走白名单，`description` 就是 alt。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管；
 * `<img>` 仍然挂在树里（只是 `hidden`），否则拿不到 `load` / `error` 事件。
 */
export function A2uiImage({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)
  const { renderMediaFallback } = useA2uiContext()
  const [status, setStatus] = useState<A2uiMediaStatus>("loading")

  const src = safeMediaUrl(values.url)
  const description = stringProp(values, "description")
  const variant = stringProp(values, "variant", "mediumFeature")
  const fit = FIT[stringProp(values, "fit", "fill")] ?? "fill"
  const fallbackState = mediaFallbackStateOf(node, values, status, "mediumFeature")
  const fallback = renderMediaFallback && fallbackState ? renderMediaFallback(fallbackState) : null

  if (!src) return <span data-a2ui-invalid-media="" hidden />

  /** `variant` 是协议字段（icon / avatar / smallFeature / ...），不给尺寸就只有满宽大图。 */
  const variantStyle = imageVariantStyle(variant)

  return (
    <>
      <img
        {...attrs}
        src={src}
        alt={description}
        data-a2ui-variant={variant}
        hidden={fallback != null}
        style={{ ...weightStyle, maxWidth: "100%", objectFit: fit, ...variantStyle }}
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
      />
      {fallback}
    </>
  )
}
