/**
 * SSE 读取：把 `/api/*` 的事件流拆成 `(event, data)` 回调。
 *
 * 自己写而不是用 EventSource：EventSource 只支持 GET，而我们要 POST 一整个
 * capabilities + 消息体。fetch + ReadableStream 是唯一能两边都满足的做法。
 *
 * 这层与 A2UI 无关 —— 以后 driver 面板、别的场景都能复用它。
 */

export interface MetaEvent {
  model: string
  sequence: number
  catalogs: { id: string; components: number }[]
  promptBytes: number
  surfaces: string[]
  reset: boolean
}

export type PartEvent =
  | { kind: "text"; text: string }
  | { kind: "a2ui"; messages: unknown[] }
  /** 模型正在 `<a2ui-json>` 块里写界面：不含正文，只是"收到多少字节"的心跳。 */
  | { kind: "building"; bytes: number }
  | { kind: "error"; code: string; message: string }

export interface DoneEvent {
  ok: boolean
  surfaces?: string[]
  aborted?: boolean
}

export type EventHandler = (event: string, data: unknown) => void

/**
 * POST 一个 JSON 体，逐条回调服务端推来的事件。
 *
 * 断流、非 2xx、JSON 坏掉都抛错 —— 调用方统一显示成一条红色提示，
 * 而不是让界面停在"正在生成"上。
 */
export async function postStream(
  path: string,
  body: unknown,
  onEvent: EventHandler,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  })

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "")
    throw new Error(`${path} ${response.status}${detail ? `：${detail.slice(0, 300)}` : ""}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  const drain = (flush = false) => {
    let boundary = buffer.indexOf("\n\n")
    while (boundary >= 0) {
      dispatch(buffer.slice(0, boundary), onEvent)
      buffer = buffer.slice(boundary + 2)
      boundary = buffer.indexOf("\n\n")
    }
    if (flush && buffer.trim()) {
      dispatch(buffer, onEvent)
      buffer = ""
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    drain()
  }
  buffer += decoder.decode()
  drain(true)
}

function dispatch(raw: string, onEvent: EventHandler): void {
  let event = "message"
  const dataLines: string[] = []

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("event:")) event = line.slice(6).trim()
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim())
  }
  if (dataLines.length === 0) return

  let data: unknown = dataLines.join("\n")
  try {
    data = JSON.parse(String(data))
  } catch {
    // 不是 JSON 就原样给出去：调试时能看到服务端到底吐了什么。
  }
  onEvent(event, data)
}
