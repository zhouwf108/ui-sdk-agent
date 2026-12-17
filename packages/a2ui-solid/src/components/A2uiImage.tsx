import { createMemo, createSignal, Show } from "solid-js"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { imageVariantStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

const FIT: Record<string, "contain" | "cover" | "fill" | "none" | "scale-down"> = {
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
 * `<img>` 仍然挂在树里（只是 `hidden`），否则拿不到 load / error 事件。
 */
export function A2uiImage(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)
  const context = useA2uiContext()

  const src = createMemo(() => safeMediaUrl(view.values().url))
  const description = () => stringProp(view.values(), "description")
  const variant = () => stringProp(view.values(), "variant", "mediumFeature")
  const fit = () => FIT[stringProp(view.values(), "fit", "fill")] ?? "fill"

  const [status, setStatus] = createSignal<A2uiMediaStatus>("loading")
  const fallbackState = createMemo(() =>
    mediaFallbackStateOf(props.node, view.values(), status(), "mediumFeature"),
  )
  const fallback = () => {
    const hook = context.renderMediaFallback
    const state = fallbackState()
    return hook && state ? hook(state) : null
  }

  return (
    <Show when={src()} fallback={<span data-a2ui-invalid-media="" hidden />}>
      {(url) => (
        <>
          <img
            {...view.attrs()}
            src={url()}
            alt={description()}
            data-a2ui-variant={variant()}
            hidden={fallback() != null}
            style={{ ...view.weightStyle(), "max-width": "100%", "object-fit": fit(), ...imageVariantStyle(variant()) }}
            onLoad={() => setStatus("loaded")}
            onError={() => setStatus("error")}
          />
          {fallback()}
        </>
      )}
    </Show>
  )
}
