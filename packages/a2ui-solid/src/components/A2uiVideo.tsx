import { createMemo, createSignal, Show } from "solid-js"
import { mediaFallbackStateOf, safeMediaUrl } from "@ui-sdk-a2ui/core"
import type { A2uiMediaStatus } from "@ui-sdk-a2ui/core"
import { useA2uiContext } from "../context"
import { videoStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。
 *
 * 宿主配了 `renderMediaFallback` 时，加载中与失败由它接管；
 * `<video>` 仍然挂在树里（只是 `hidden`），否则拿不到 loadedmetadata / error。
 */
export function A2uiVideo(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)
  const context = useA2uiContext()

  const src = createMemo(() => safeMediaUrl(view.values().url))
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  const poster = createMemo(() => safeMediaUrl(view.values().posterUrl))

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
        <>
          <video
            {...view.attrs()}
            src={url()}
            poster={poster()}
            controls
            preload="metadata"
            playsinline
            hidden={fallback() != null}
            style={{ ...view.weightStyle(), ...videoStyle() }}
            onLoadedMetadata={() => setStatus("loaded")}
            onError={() => setStatus("error")}
          />
          {fallback()}
        </>
      )}
    </Show>
  )
}
