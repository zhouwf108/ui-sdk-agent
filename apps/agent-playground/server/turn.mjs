/**
 * 一轮对话：prompt → 模型 → 流式解析 → SSE。
 *
 * 这一段是整个 demo 的重点，因为"由谁提供能力"在这里最清楚：
 *
 *   prompt    @a2ui/agent 的 A2uiRequestProcessor.promptSnippet（catalog schema → 提示词）
 *   模型      server/model.mjs（原始文本，不解析）
 *   解析      processor.openStream()（`<a2ui-json>` → AgentToRendererMessage，逐块校验）
 *   发送      本文件（SSE，事件里只有 text / a2ui / error 三种 part）
 *
 * 注意解析器绑的是**会话级 RendererState**：模型回 `updateDataModel` 时，它要能查到
 * 上一轮那张 surface，否则按协议就该拒。这也是"界面能原地更新"的技术前提。
 */
import { A2uiRequestProcessor, DirectJsonFormatFactory } from "@a2ui/agent"
import { noteSurfaces, surfaceInventory } from "./conversation.mjs"

/** 产品侧规则。格式规则（`<a2ui-json>`、组件顺序、标识符）由 promptSnippet 负责，这里不重复。 */
const ROLE = `你是嵌在业务系统里的界面 agent。回答用中文，简洁，不要复述这些规则。

什么时候输出界面：
- 需要展示结构化信息、或需要用户填/选某些东西时，输出 A2UI 块；
- 纯文字就能说清的问题，只回文字，不要为了用而用。

界面怎么改：
- 需要一张新界面时输出 createSurface，surfaceId 在本次会话内必须唯一（用 chat_1、chat_2 这样递增）；
- 已有的 surface 不要重建，用 updateDataModel / updateComponents 改它，下面会列出当前有哪些；
- 组件名只能来自提示词里给出的 catalog，不要发明。

交互：
- 按钮用 action.event 派发事件，需要把用户填的值带回服务端时用 { "@path": "/字段" }；
- 不要在文字里重复界面已经显示的内容。`

/**
 * @param {object} options
 * @param {object} options.session        会话（含 state / history / surfaces / sequence）
 * @param {import("@a2ui/agent").CatalogApi[]} options.catalogs 本轮协商出的活动 catalog
 * @param {object} options.model
 * @param {string} options.modelName
 * @param {{ kind: "chat" | "action", text?: string, action?: unknown }} options.turn
 * @param {(event: string, data: unknown) => void} options.send
 * @param {() => boolean} [options.isAborted]
 */
export async function runTurn({ session, catalogs, model, modelName, turn, send, isAborted }) {
  const processor = new A2uiRequestProcessor(catalogs, undefined, new DirectJsonFormatFactory())

  const system = [
    ROLE,
    `当前界面（会话 ${session.id}）：\n${surfaceInventory(session)}`,
    processor.promptSnippet,
  ].join("\n\n")

  const userContent = turn.kind === "action" ? actionToUserMessage(turn.action) : String(turn.text ?? "")
  const messages = [{ role: "system", content: system }, ...session.history, { role: "user", content: userContent }]

  send("meta", {
    model: modelName,
    sequence: session.sequence + 1,
    catalogs: catalogs.map((catalog) => ({ id: catalog.id, components: catalog.components.size })),
    promptBytes: system.length,
    surfaces: [...session.surfaces.keys()],
    reset: session.reset,
  })
  session.reset = false

  const stream = processor.openStream({ wrapped: true, state: session.state, afterRejectedBlock: "continue" })

  let raw = ""
  let aborted = false

  const flush = (parts) => {
    for (const part of parts) {
      if (part.type === "text") {
        if (part.text) send("part", { kind: "text", text: part.text })
        continue
      }
      if (part.type === "a2ui") {
        noteSurfaces(session, part.a2ui)
        send("part", { kind: "a2ui", messages: part.a2ui })
        continue
      }
      // ErrorPart：模型某一块写坏了。整轮不中断，界面上显示一条红字即可。
      send("part", {
        kind: "error",
        code: part.error?.code ?? "PARSE_ERROR",
        message: part.error?.message ?? String(part.error),
      })
    }
  }

  try {
    // `turn.sequence` 只给脚本模型用：它拿它拼 surfaceId（expense-1、expense-2…），
    // 保证同一会话里每轮的新界面 id 唯一。真模型自己起 id，这个字段会被忽略。
    const modelTurn = { ...turn, sequence: session.sequence + 1 }
    for await (const chunk of model.stream(messages, { model: modelName, turn: modelTurn })) {
      if (isAborted?.()) {
        aborted = true
        break
      }
      raw += chunk
      flush(stream.feed(chunk))
    }
    if (!aborted) flush(stream.close())
  } catch (error) {
    send("part", {
      kind: "error",
      code: error?.code ?? "MODEL_ERROR",
      message: error instanceof Error ? error.message : String(error),
    })
  }

  if (aborted) {
    send("done", { ok: false, aborted: true })
    return
  }

  session.history.push({ role: "user", content: userContent })
  session.history.push({ role: "assistant", content: stripBlocks(raw) })
  // history 只留最近 12 条：system prompt 每轮都带着 catalog，本来就很大。
  if (session.history.length > 12) session.history.splice(0, session.history.length - 12)
  session.sequence += 1

  send("done", { ok: true, surfaces: [...session.surfaces.keys()] })
}

/**
 * 界面上发生的事，怎么讲给模型听。
 *
 * 这不是协议消息，是**产品层**的选择：A2UI 只规定了 action 信封长什么样，
 * 把它转成一句自然语言（或者原样塞进 user 消息）由 agent 决定。
 */
function actionToUserMessage(action) {
  const name = String(action?.name ?? "")
  const context = action?.context ?? {}
  const entries = Object.entries(context)
  const detail =
    entries.length === 0
      ? "（没有附带数据）"
      : entries.map(([key, value]) => `  ${key}=${formatValue(value)}`).join("\n")

  return [
    `用户在界面上操作了：${name}（surfaceId=${String(action?.surfaceId ?? "")}）。`,
    "随动作带回的数据：",
    detail,
    "请按业务含义继续：需要的话改这张界面的数据模型，不要重建界面。",
  ].join("\n")
}

function formatValue(value) {
  if (typeof value === "string") return JSON.stringify(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/** history 里不重复塞 A2UI 块：界面已经在 state 里了，文本再带一遍是纯浪费 token。 */
function stripBlocks(raw) {
  return raw.replace(/<a2ui-json>[\s\S]*?<\/a2ui-json>/g, "（已渲染界面）").trim()
}
