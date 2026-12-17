/**
 * 对话状态与传输：整个"对话 → 界面 → 动作 → 对话"的闭环都在这里。
 *
 * 状态分两半，这是刻意的：
 * - `turns`  显示用的消息（文本块 + surface 锚点 + 提示）；
 * - `a2ui.store`  真正的 surface 树与数据模型。
 *
 * surface 不进 turns，只存一个 id。否则每次重渲染都会把 surface 当数据复制一遍，
 * 输入框焦点、滚动位置、dataModel 绑定全都会抖。
 */
import { reactive, ref } from "vue"
import { UI_SDK_CATALOG_ID, toWireMessage } from "@ui-sdk-a2ui/vue"
import type { A2uiAction, A2uiAgentFunctionCall, A2uiIssue } from "@ui-sdk-a2ui/vue"
import { selectedModel } from "../../app/model"
import { traceFinish, traceStart } from "../../app/trace"
import { postStream } from "../../app/transport"
import type { DoneEvent, MetaEvent, PartEvent } from "../../app/transport"
import { a2ui } from "./a2ui"

export type Block =
  | { type: "text"; text: string }
  | { type: "surface"; surfaceId: string }
  | { type: "notice"; tone: "error" | "info"; text: string }

export type TurnRole = "user" | "assistant" | "event"

export interface Turn {
  id: string
  role: TurnRole
  /** 用户输入 / 事件描述；assistant 的文字在 blocks 里。 */
  text?: string
  blocks: Block[]
  status: "streaming" | "done" | "error"
  model?: string
  promptBytes?: number
  /** 这一轮里模型对已有 surface 的数据模型改了几处（见 `updatedPaths` 的去重说明）。 */
  updates: number
  /**
   * 本轮改过的数据路径，`surfaceId + path` 形式。
   *
   * 为什么要记路径而不是数消息：流式解析器对 `updateDataModel` 这类"会增长"的消息
   * 先在值到达时发一次、块闭合时再发一次（见 `DirectJsonResponseStream`）。照消息计数，
   * 改一个字段会显示成"2 次"，而界面上只动了一处。
   */
  updatedPaths: string[]
  /** 这一轮开始的本机时间（只有 assistant 轮记）：界面靠它显示"已经等了多久"。 */
  startedAt?: number
  /**
   * 模型正在写界面块时，已收到的响应字节数；0 表示不在块里。
   *
   * 为什么需要它：`createSurface` 是原子的（重复创建即错），解析器要等整条消息闭合、
   * 整树校验通过才下发 —— 一张 4 KB 的界面就有十几秒没有任何 part。没有这条心跳，
   * 那段时间界面完全是静止的，看起来像"没有流式输出"。
   */
  buildingBytes?: number
  /**
   * 最后一次从服务端收到内容的时刻。
   *
   * 实测模型会先给一句散文、再花 9 秒默写界面、最后把余下几句一次交来。中间那段既不该
   * 假装在打字，也不该什么都不说 —— 界面靠这个时间戳判断"安静了多久"。
   */
  lastPartAt?: number
}

export const turns = reactive<Turn[]>([])
export const issues = reactive<A2uiIssue[]>([])
export const busy = ref(false)
export const conversationId = ref(newId())

export const GREETING =
  "说说你要什么，我现场搭界面 —— 试试「帮我做个差旅报销单」「请假三天」「看看本周经营数据」。"

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `conv-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

let turnSequence = 0
function nextTurnId(): string {
  turnSequence += 1
  return `turn-${turnSequence}`
}

/* ── 配置：渲染器能力声明 ───────────────────────────────────────────── */

/**
 * 发给 agent 的能力声明。
 *
 * 只内联**自建** catalog：basic 那份 40 KB，而任何合规 agent 都自带，
 * 每轮重发一遍就是白烧 token（`@a2ui/agent` 收到后也会以 "already active" 丢掉）。
 * `supportedCatalogIds` 仍然带上 basic —— 那只是两个 id 的字符串，用于让 agent 激活它自己那份。
 */
export function rendererCapabilities(): { payload: Record<string, unknown>; bytes: number; skipped: string[] } {
  const raw = a2ui.store.getRendererCapabilities({ includeInlineCatalogs: true }) as Record<string, unknown>
  const versioned = (raw["1.0"] ?? {}) as { inlineCatalogs?: unknown[] }
  const docs = Array.isArray(versioned.inlineCatalogs) ? versioned.inlineCatalogs : []

  const kept: unknown[] = []
  const skipped: string[] = []
  for (const doc of docs) {
    const id = catalogIdOf(doc)
    if (id === UI_SDK_CATALOG_ID) skipped.push(id)
    else kept.push(doc)
  }

  const payload = { ...raw, "1.0": { ...versioned, inlineCatalogs: kept } }
  return { payload, bytes: JSON.stringify(payload).length, skipped }
}

function catalogIdOf(doc: unknown): string {
  if (!doc || typeof doc !== "object") return ""
  const record = doc as Record<string, unknown>
  return String(record.catalogId ?? record.$id ?? "")
}

/* ── 发送 ───────────────────────────────────────────────────────────── */

export async function sendMessage(input: string): Promise<void> {
  const text = input.trim()
  if (!text || busy.value) return

  turns.push({ id: nextTurnId(), role: "user", text, blocks: [], status: "done", updates: 0, updatedPaths: [] })
  const assistant = pushAssistant()

  const capabilities = rendererCapabilities()
  await run("/api/chat", {
    conversationId: conversationId.value,
    message: text,
    capabilities: capabilities.payload,
    model: selectedModel.value,
  }, assistant, "chat", text)
}

/** `createA2ui` 的 onAction：界面上点了按钮 / 选了选项。 */
export async function handleAction(action: A2uiAction): Promise<void> {
  if (busy.value) return

  const label = action.name || "(未命名动作)"
  turns.push({
    id: nextTurnId(),
    role: "event",
    text: `你在界面上点了「${label}」`,
    blocks: [],
    status: "done",
    updates: 0,
    updatedPaths: [],
  })
  const assistant = pushAssistant()

  // context 已经在渲染器里按 {"@path": ...} 展开成了真实值，原样发给 agent 即可。
  //
  // 还要把数据模型一起带上：协议里 `createSurface.sendDataModel` 的语义就是「渲染器把
  // 数据模型随动作带回来」，官方的消息形状是 `rendererDataModel`（`{ version, surfaces }`）。
  // 不带的话 agent 只看得到 context（比如删行只有一个 index），它写回整份列表时无从知道
  // 其它行用户填了什么，就会用空值覆盖掉。
  const dataModel = currentDataModel()
  await run("/api/action", {
    conversationId: conversationId.value,
    action: {
      surfaceId: action.surfaceId,
      name: action.name,
      sourceComponentId: action.sourceComponentId,
      context: action.context ?? {},
    },
    ...(dataModel ? { dataModel } : {}),
    capabilities: rendererCapabilities().payload,
    model: selectedModel.value,
  }, assistant, "action", label)
}

/**
 * 渲染器当前的数据模型快照（`createSurface.sendDataModel` 为真的 surface 才有）。
 *
 * `getRendererDataModel()` 在多个 surface 协议版本冲突时会抛，这里不让它把动作本身弄挂：
 * 拿不到就是没得带，比整条动作发不出去好。
 */
function currentDataModel(): Record<string, unknown> | undefined {
  try {
    return a2ui.store.getRendererDataModel()
  } catch {
    return undefined
  }
}

/**
 * `createA2ui` 的 onOutbound：`callAgentFunction` 的应答。
 *
 * 走的是 A2UI 的双向 RPC：渲染器挂起一个调用，agent 用同一 `functionCallId` 回
 * `agentFunctionResponse`，挂起的 action 才拿到值。
 *
 * 注意出站消息**已经被本包归一化过**：`call.call` 是 `{ name, args, catalogId? }`，
 * 不是协议里的 `callFunction["@call"]`。发给 agent 时用 `toWireMessage()` 还原成协议原文，
 * 这样服务端（以及将来真接一个远端 agent）看到的就是 A2UI 1.0 的信封。
 */
export async function handleOutbound(message: { type?: string } & Record<string, unknown>): Promise<void> {
  if (message.type !== "callAgentFunction") return
  const call = message as unknown as A2uiAgentFunctionCall
  const entry = traceStart("agent-function", call.call.name || "(未命名)", `surfaceId=${call.surfaceId}`, call)

  try {
    const response = await fetch("/api/agent-function", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId: conversationId.value, message: toWireMessage(call) }),
    })
    const result = (await response.json()) as { value?: unknown; error?: { code: string; message: string } }

    a2ui.process([
      {
        version: "1.0",
        agentFunctionResponse: result.error
          ? { functionCallId: call.functionCallId, error: result.error }
          : { functionCallId: call.functionCallId, value: result.value },
      },
    ])

    traceFinish(
      entry,
      result.error ? "error" : "ok",
      result.error ? result.error.message : summarizeValue(result.value),
      result,
    )
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    a2ui.process([
      { version: "1.0", agentFunctionResponse: { functionCallId: call.functionCallId, error: { code: "NETWORK", message: reason } } },
    ])
    traceFinish(entry, "error", reason)
  }
}

export function handleError(issue: A2uiIssue): void {
  // 同一条错误在流式里会被反复报：每来一帧，`@checks` 就重新求值一次，数据没就绪时
  // 每次都报同一句。面板上只留一条（并挪到最前），否则 20 条的容量全被一句话占满。
  const key = issueKey(issue)
  const existing = issues.findIndex((item) => issueKey(item) === key)
  if (existing >= 0) issues.splice(existing, 1)
  issues.unshift(issue)
  if (issues.length > 20) issues.pop()
}

function issueKey(issue: A2uiIssue): string {
  return `${issue.code}\u0000${issue.surfaceId ?? ""}\u0000${issue.message}`
}

/* ── 内部 ───────────────────────────────────────────────────────────── */

function pushAssistant(): Turn {
  // 必须建成 reactive 再推入：`turns.push(raw)` 之后数组里存的是原始对象，
  // 而后面所有 `turn.status = ...` / `turn.blocks.push(...)` 都发生在这个对象上。
  // 改原始对象不会触发依赖收集，`computed` 会一直拿着旧值（界面看着"卡住"就是这个）。
  const turn = reactive<Turn>({
    id: nextTurnId(),
    role: "assistant",
    blocks: [],
    status: "streaming",
    updates: 0,
    updatedPaths: [],
    startedAt: Date.now(),
    buildingBytes: 0,
    lastPartAt: Date.now(),
  })
  turns.push(turn)
  return turn
}

async function run(
  path: string,
  body: Record<string, unknown>,
  turn: Turn,
  kind: "chat" | "action",
  label: string,
): Promise<void> {
  busy.value = true
  const entry = traceStart(kind, label, `${selectedModel.value} · 等待首包`, body)

  try {
    await postStream(path, body, (event, data) => applyEvent(event, data, turn))
    if (turn.status === "streaming") turn.status = "done"
    traceFinish(entry, turn.status === "error" ? "error" : "ok", summarizeTurn(turn), {
      promptBytes: turn.promptBytes,
      updates: turn.updates,
      surfaces: a2ui.store.surfaceIds,
    })
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error)
    turn.status = "error"
    turn.blocks.push({ type: "notice", tone: "error", text })
    traceFinish(entry, "error", text)
  } finally {
    busy.value = false
  }
}

function applyEvent(event: string, data: unknown, turn: Turn): void {
  if (event === "meta") {
    const meta = data as MetaEvent
    turn.model = meta.model
    turn.promptBytes = meta.promptBytes
    if (meta.reset) {
      turn.blocks.push({ type: "notice", tone: "info", text: "catalog 变了，服务端已重建会话状态" })
    }
    return
  }

  if (event === "done") {
    const done = data as DoneEvent
    turn.status = done.ok ? "done" : "error"
    turn.buildingBytes = 0
    // 收尾校验：中间帧按"进行中"的规则应用（悬空引用、孤儿都不拦），
    // 块闭合后按整树严格复检一次 —— 真正的拓扑问题在这里报，不会漏。
    a2ui.store.checkTopology(done.surfaces)
    return
  }

  if (event !== "part") return
  const part = data as PartEvent
  turn.lastPartAt = Date.now()

  if (part.kind === "building") {
    turn.buildingBytes = part.bytes
    return
  }

  // 出了块（文字继续，或界面已下发）就不再显示"正在生成界面"。
  turn.buildingBytes = 0

  if (part.kind === "text") {
    appendText(turn, part.text)
    return
  }

  if (part.kind === "error") {
    turn.blocks.push({ type: "notice", tone: "error", text: `${part.code}：${part.message}` })
    return
  }

  // a2ui：逐条投给渲染器，**先处理再挂锚点**，这样 surface 组件挂载时树已经在了。
  for (const message of part.messages) {
    a2ui.process(message)
    const created = (message as { createSurface?: { surfaceId?: string } }).createSurface
    if (created?.surfaceId) {
      turn.blocks.push({ type: "surface", surfaceId: created.surfaceId })
      continue
    }
    noteUpdate(turn, message as Record<string, unknown>)
  }
}

/** 记一次"界面被改"，按 `surfaceId + path` 去重：同一个字段的渐进增长算一处。 */
function noteUpdate(turn: Turn, message: Record<string, unknown>): void {
  const updated = message.updateDataModel as { surfaceId?: string; path?: string } | undefined
  const key = updated ? `data:${updated.surfaceId ?? ""}${updated.path ?? ""}` : null
  if (key === null || !turn.updatedPaths.includes(key)) {
    if (key !== null) turn.updatedPaths.push(key)
    turn.updates += 1
  }
}

function appendText(turn: Turn, text: string): void {
  if (!text) return
  const last = turn.blocks[turn.blocks.length - 1]
  if (last?.type === "text") last.text += text
  else turn.blocks.push({ type: "text", text })
}

function summarizeTurn(turn: Turn): string {
  const surfaces = turn.blocks.filter((block) => block.type === "surface").length
  const parts = [`${selectedModel.value}`]
  if (turn.promptBytes) parts.push(`prompt ${(turn.promptBytes / 1024).toFixed(1)}KB`)
  if (surfaces > 0) parts.push(`${surfaces} 张界面`)
  if (turn.updates > 0) parts.push(`${turn.updates} 次更新`)
  return parts.join(" · ")
}

function summarizeValue(value: unknown): string {
  if (value === undefined || value === null) return "(无返回值)"
  try {
    const text = JSON.stringify(value)
    return text.length > 80 ? `${text.slice(0, 80)}…` : text
  } catch {
    return String(value)
  }
}

/* ── 重置 ───────────────────────────────────────────────────────────── */

/** 清空对话：界面上的 surface 一起删，服务端换一个 conversationId 自然拿到新状态。 */
export function resetConversation(): void {
  if (busy.value) return
  for (const surfaceId of a2ui.store.surfaceIds) a2ui.store.deleteSurface(surfaceId)
  turns.length = 0
  issues.length = 0
  conversationId.value = newId()
}
