import type { CSSProperties } from "react"
import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

const FIT: Record<string, CSSProperties["objectFit"]> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

/** 原生 `img`：URL 走白名单，`description` 就是 alt。 */
export function A2uiImage({ node }: A2uiNodeProps) {
  const { values, attrs, weightStyle } = useA2uiNode(node)

  const src = safeMediaUrl(values.url)
  if (!src) return <span data-a2ui-invalid-media="" hidden />

  const description = stringProp(values, "description")
  const variant = stringProp(values, "variant", "mediumFeature")
  const fit = FIT[stringProp(values, "fit", "fill")] ?? "fill"

  return (
    <img
      {...attrs}
      src={src}
      alt={description}
      data-a2ui-variant={variant}
      style={{ ...weightStyle, maxWidth: "100%", objectFit: fit }}
    />
  )
}
