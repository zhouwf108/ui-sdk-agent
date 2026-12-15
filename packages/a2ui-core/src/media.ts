import type { ComponentNode } from "./adapter"
import { stringProp } from "./binding"
import type { A2uiProps } from "./types"

const SAFE_SCHEMES = new Set(["http:", "https:"])
const DATA_PREFIXES = ["data:image/", "data:video/", "data:audio/"]

function hasScheme(value: string): boolean {
  // 第一个 "/" 之前的冒号才算 scheme；"a/b:c" 是相对路径。
  const slash = value.indexOf("/")
  const colon = value.indexOf(":")
  return colon > 0 && (slash === -1 || colon < slash)
}

/**
 * A2UI 媒体 URL 的 scheme 白名单。
 *
 * 规范只允许 `http:` / `https:` / `data:` 与相对路径，且 `http(s)` 必须带 `//` 与 host。
 * 不能只靠浏览器兜底：`<img src>` 不会执行 `javascript:`，但 `data:text/html`
 * 在不同宿主里的处理并不一致，外包一层白名单成本很低。
 */
export function isSafeMediaUrl(value: unknown): value is string {
  if (typeof value !== "string") return false
  const url = value.trim()
  if (!url) return false
  if (/[\u0000-\u001F\u007F]/.test(url)) return false

  if (!hasScheme(url)) return true

  const lower = url.toLowerCase()
  if (lower.startsWith("data:")) {
    return DATA_PREFIXES.some((prefix) => lower.startsWith(prefix))
  }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (!SAFE_SCHEMES.has(parsed.protocol)) return false
  return parsed.hostname.length > 0 && lower.includes(`${parsed.protocol}//`)
}

/** 安全则返回原 URL（去掉首尾空白），否则 `undefined`。 */
export function safeMediaUrl(value: unknown): string | undefined {
  return isSafeMediaUrl(value) ? value.trim() : undefined
}

/**
 * 媒体部件的加载状态。
 *
 * `loaded` 只是内部状态：兜底只在 `loading` / `error` 两个态下渲染。
 */
export type A2uiMediaStatus = "loading" | "loaded" | "error"

/**
 * 宿主兜底钩子的入参。
 *
 * `Image` / `Video` / `AudioPlayer` 都没有"兜底内容"这个协议字段 —— 加 per-node 字段会破坏
 * basic 18 的 parity，所以兜底只能是宿主级钩子（`A2uiContext.renderMediaFallback`），
 * agent 看不到它。渲染器自己也绝不拿 `description` 猜首字母去画占位图。
 */
export interface A2uiMediaFallbackState {
  status: Exclude<A2uiMediaStatus, "loaded">
  /** `Image` / `Video` 的 `variant`；`AudioPlayer` 或未声明时为空串。 */
  variant: string
  /** `description`：图片的 alt、音视频的标题都来自它。 */
  description?: string
  /** 触发兜底的节点，宿主可以直接读 `url` 等属性。 */
  node: ComponentNode
}

/**
 * `loading` / `error` 时生成钩子入参，`loaded` 时返回 `undefined`（不渲染兜底）。
 *
 * 六个适配器共用，保证同一份 payload 在不同框架里拿到同样的 `status` / `variant`。
 */
export function mediaFallbackStateOf(
  node: ComponentNode,
  values: A2uiProps,
  status: A2uiMediaStatus,
  fallbackVariant = "",
): A2uiMediaFallbackState | undefined {
  if (status === "loaded") return undefined
  const description = stringProp(values, "description")
  return {
    status,
    variant: stringProp(values, "variant", fallbackVariant),
    ...(description ? { description } : {}),
    node,
  }
}
