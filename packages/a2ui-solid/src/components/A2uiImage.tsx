import { createMemo, Show } from "solid-js"
import { safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

const FIT: Record<string, "contain" | "cover" | "fill" | "none" | "scale-down"> = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
}

/** 原生 `img`：URL 走白名单，`description` 就是 alt。 */
export function A2uiImage(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const src = createMemo(() => safeMediaUrl(view.values().url))
  const description = () => stringProp(view.values(), "description")
  const variant = () => stringProp(view.values(), "variant", "mediumFeature")
  const fit = () => FIT[stringProp(view.values(), "fit", "fill")] ?? "fill"

  return (
    <Show when={src()} fallback={<span data-a2ui-invalid-media="" hidden />}>
      {(url) => (
        <img
          {...view.attrs()}
          src={url()}
          alt={description()}
          data-a2ui-variant={variant()}
          style={{ ...view.weightStyle(), "max-width": "100%", "object-fit": fit() }}
        />
      )}
    </Show>
  )
}
