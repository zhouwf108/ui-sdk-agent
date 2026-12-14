import { createMemo, Show } from "solid-js"
import { safeMediaUrl } from "@ui-sdk-a2ui/core"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 原生 `video`；`src` 与 `posterUrl` 都要过 scheme 白名单。 */
export function A2uiVideo(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const src = createMemo(() => safeMediaUrl(view.values().url))
  // 海报帧同样过白名单：agent 可能把 `javascript:` 写进 posterUrl
  const poster = createMemo(() => safeMediaUrl(view.values().posterUrl))

  return (
    <Show when={src()} fallback={<span data-a2ui-invalid-media="" hidden />}>
      {(url) => (
        <video
          {...view.attrs()}
          src={url()}
          poster={poster()}
          controls
          preload="metadata"
          playsinline
          style={{ ...view.weightStyle(), "max-width": "100%" }}
        />
      )}
    </Show>
  )
}
