/**
 * 模型适配层：只负责"吐文本"，不碰 A2UI。
 *
 * 这条边界让 A2UI 的整条链路（prompt 生成、流式解析、校验、SSE 下发）与模型实现无关：
 * 换供应商只改这一个文件；没有 key 时脚本模型照样把同一条链路跑起来（离线开发、CI、截图）。
 *
 * 配置（见 .env.example）：
 *   AGENT_LLM_BASE_URL   默认 https://api.openai.com/v1
 *   AGENT_LLM_API_KEY    缺这一项就用脚本模型
 *   AGENT_LLM_MODELS     逗号分隔，第一个是默认；前端下拉从这里来
 *
 * 为什么自己写这 40 行而不引 AI SDK：这一层要交给 `@a2ui/agent` 的是**模型原始文本**，
 * 中间任何一层"message part"抽象都会改变段边界，而流式解析器的行为正是我们要验的东西。
 */
import { scriptedModel } from "./scenarios.mjs"

const DEFAULT_BASE_URL = "https://api.openai.com/v1"
const FALLBACK_MODEL = "gpt-4o-mini"

/**
 * @returns {{
 *   kind: "openai-compatible" | "scripted",
 *   models: string[],
 *   defaultModel: string,
 *   endpoint?: string,
 *   describe(): Record<string, unknown>,
 *   resolve(requested?: unknown): string,
 *   stream(messages: unknown[], options?: { model?: string }): AsyncGenerator<string>,
 * }}
 */
export function createModel(env = process.env) {
  const apiKey = (env.AGENT_LLM_API_KEY ?? "").trim()
  if (!apiKey) {
    const scripted = scriptedModel()
    return { ...scripted, resolve: () => scripted.defaultModel }
  }

  const baseUrl = (env.AGENT_LLM_BASE_URL ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, "")
  const models = parseModels(env.AGENT_LLM_MODELS)
  const defaultModel = models[0] ?? FALLBACK_MODEL

  return {
    kind: "openai-compatible",
    endpoint: baseUrl,
    models: models.length > 0 ? models : [defaultModel],
    defaultModel,
    /** 只允许白名单里的模型：前端传什么都不该能顶掉配置。 */
    resolve(requested) {
      if (typeof requested !== "string") return defaultModel
      return this.models.includes(requested) ? requested : defaultModel
    },
    describe() {
      return { kind: this.kind, models: this.models, defaultModel: this.defaultModel, endpoint: this.endpoint }
    },
    async *stream(messages, options = {}) {
      yield* streamCompletion({ baseUrl, apiKey, model: options.model ?? defaultModel, messages })
    },
  }
}

function parseModels(raw) {
  return (raw ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
}

/**
 * OpenAI 兼容的流式补全。
 *
 * 不做任何解析：`<a2ui-json>` 块由 `@a2ui/agent` 的解析器处理，这里只保证"文本一块一块地到"。
 */
async function* streamCompletion({ baseUrl, apiKey, model, messages }) {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, stream: true, temperature: 0.2 }),
  })

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "")
    throw new Error(`模型返回 ${response.status}：${detail.slice(0, 600) || "(空响应)"}`)
  }

  const decoder = new TextDecoder()
  let buffer = ""

  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true })
    let boundary = buffer.indexOf("\n\n")
    while (boundary >= 0) {
      const text = readDelta(buffer.slice(0, boundary))
      buffer = buffer.slice(boundary + 2)
      if (text) yield text
      boundary = buffer.indexOf("\n\n")
    }
  }

  const tail = readDelta(buffer)
  if (tail) yield tail
}

/** 从一条 SSE 事件里取出增量文本；`[DONE]`、心跳、非 JSON 行一律忽略。 */
function readDelta(event) {
  for (const line of event.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue
    const payload = line.slice(5).trim()
    if (!payload || payload === "[DONE]") continue
    let parsed
    try {
      parsed = JSON.parse(payload)
    } catch {
      continue
    }
    if (parsed.error) throw new Error(parsed.error.message ?? "模型返回错误")
    const content = parsed.choices?.[0]?.delta?.content
    if (typeof content === "string") return content
  }
  return ""
}
