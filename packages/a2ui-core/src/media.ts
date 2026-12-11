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
