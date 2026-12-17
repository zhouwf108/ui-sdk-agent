import { createMemo, createSignal, Show } from "solid-js"
import { mediaFallbackStateOf, safeMediaUrl, stringProp } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { captionStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 原生 `audio`；描述既是可见标题，也是播放器的可访问名。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管（描述标题仍然保留）。
 */
export function A2uiAudioPlayer(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)
  const context = useA2uiContext()

  const src = createMemo(() => safeMediaUrl(view.values().url))
  const description = () => stringProp(view.values(), "description")
  /** 显式的 `@accessibility.label` 优先；没有时退回描述，避免播放器变成无名控件。 */
  const audioAttrs = () => {
    const attrs = view.ariaAttrs()
    const described = description()
    if (attrs["aria-label"] || !described) return attrs
    return { ...attrs, "aria-label": described }
  }

  const [status, setStatus] = createSignal<A2uiMediaStatus>("loading")
  const fallbackState = createMemo(() => mediaFallbackStateOf(props.node, view.values(), status()))
  const fallback = () => {
    const hook = context.renderMediaFallback
    const state = fallbackState()
    return hook && state ? hook(state) : null
  }

  return (
    <Show when={src()} fallback={<span data-a2ui-invalid-media="" hidden />}>
      {(url) => (
        <div
          {...view.dataAttrs()}
          style={{ ...view.weightStyle(), display: "flex", "flex-direction": "column", gap: "0.25rem" }}
        >
          <Show when={description()}>
            {(label) => (
              <span data-a2ui-audio-description="" style={captionStyle()}>
                {label()}
              </span>
            )}
          </Show>
          <audio
            {...audioAttrs()}
            src={url()}
            controls
            preload="metadata"
            hidden={fallback() != null}
            onLoadedMetadata={() => setStatus("loaded")}
            onError={() => setStatus("error")}
          />
          {fallback()}
        </div>
      )}
    </Show>
  )
}
