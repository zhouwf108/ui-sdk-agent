/**
 * 一轮对话：prompt → 模型 → 流式解析 → SSE。
 *
 * 这一段是整个 demo 的重点，因为"由谁提供能力"在这里最清楚：
 *
 *   prompt    @a2ui/agent 的 A2uiRequestProcessor.promptSnippet（catalog schema → 提示词）
 *   模型      server/model.mjs（原始文本，不解析）
 *   解析      processor.openStream()（`<a2ui-json>` → AgentToRendererMessage，逐块校验）
 *   发送      本文件（SSE，事件里只有 text / a2ui / error 三种 part，外加一条不计入正文的 progress）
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

排版：
- 协议没有 gap / padding / style / className 这类字段，行距与卡片内边距由渲染器统一兜底，
  不要发明这些属性；要分组就用 Card，要分隔就用 Divider 或标题层级。

交互：
- 按钮用 action.event 派发事件，需要把用户填的值带回服务端时用 { "@path": "/字段" }；
- 不要在文字里重复界面已经显示的内容。

数据：
- @path 是 RFC 6901 JSON 指针（/dict/name、/items/0/label）；
- 改列表要整份写回：{"updateDataModel":{"surfaceId":"x","path":"/items","value":[旧项..., 新项]}}；
  /items/- 这种 JSON Patch 的追加写法协议不支持，会被渲染器拒掉。
- @checks 引用的字段必须在数据模型里先有值（哪怕空字符串 / 空数组）。改已有界面的结构时，
  同一个块里先发 updateDataModel 把新字段初始化，再发 updateComponents 引用它们。数组里每一行
  都要带上该行 @checks 引用的字段 —— 校验函数拿到 undefined 会在渲染端报 EXPRESSION_ERROR。
- 整份写回数组（增/删行）时，其它行用户已经填过的值必须原样保留：动作消息里会带当前数据模型，
  照它改，不要自己重编一份，否则用户的输入会被空值覆盖。`

/**
 * 界面块里的进度上报间隔。
 *
 * 250ms 是"看得出在动"和"别把 SSE 刷成噪音"之间的折中：一张界面的生成通常十几秒，
 * 这个频率下最多几十条事件。
 */
const PROGRESS_INTERVAL_MS = 250

/**
 * @param {object} options
 * @param {object} options.session        会话（含 state / history / surfaces / sequence）
 * @param {import("@a2ui/agent").CatalogApi[]} options.catalogs 本轮协商出的活动 catalog
 * @param {object} options.model
 * @param {string} options.modelName
 * @param {{ kind: "chat" | "action", text?: string, action?: unknown, dataModel?: unknown }} options.turn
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

  const userContent = turn.kind === "action" ? actionToUserMessage(turn.action, turn.dataModel) : String(turn.text ?? "")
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
  let lastProgressAt = 0

  /**
   * 这一块里还没发出去的 `updateDataModel`，按 `surfaceId + path` 只留最后一版。
   *
   * 为什么攒着：`updateDataModel` 也是"会增长"的消息，解析器会在值每长一截时发一帧。
   * 一帧 `{"value":{}}` 就等于把整份数据模型清空，随后再逐键长回来 —— 渲染器那边
   * `@checks` 里的 `required` / `regex` 会在空帧上收到 `undefined`，报一串
   * `EXPRESSION_ERROR`（`path: ["value"] Required`），而最终数据其实是好的。
   *
   * 攒到块闭合只发最终值，中间态就不会到达渲染器；`updateComponents` 不受影响，
   * 界面结构照样边写边长。数据是"填值"，晚几百毫秒没有观感损失。
   */
  const pendingData = new Map()
  const flushData = () => {
    if (pendingData.size === 0) return
    const messages = [...pendingData.values()]
    pendingData.clear()
    send("part", { kind: "a2ui", messages })
  }

  const flush = (parts) => {
    for (const part of parts) {
      if (part.type === "text") {
        // 文字出现在界面之后，说明块已经闭合：先把攒着的最终数据交出去。
        flushData()
        if (part.text) send("part", { kind: "text", text: part.text })
        continue
      }
      if (part.type === "a2ui") {
        const dataModel = part.a2ui.filter((message) => message.updateDataModel)
        const rest = part.a2ui.filter((message) => !message.updateDataModel)
        if (rest.length > 0) {
          flushData()
          noteSurfaces(session, rest)
          send("part", { kind: "a2ui", messages: rest })
        }
        for (const message of dataModel) {
          const body = message.updateDataModel
          pendingData.set(`${body.surfaceId ?? ""}\u0000${body.path ?? ""}`, message)
        }
        continue
      }
      // ErrorPart：模型某一块写坏了。整轮不中断，界面上显示一条红字即可。
      flushData()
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
      const arrived = stream.feed(chunk)
      flush(arrived)
      // 块里的沉默要变成可见的活动。
      //
      // `createSurface` 在协议里是原子的：重复创建即报错，所以解析器必须等这一条消息
      // 整条闭合、并通过整树校验才下发。一张 4 KB 的界面就是十几秒没有任何 part ——
      // 界面看起来像卡死，其实模型一直在写。这里按节流报一次"收到多少字节"。
      //
      // `updateComponents` / `updateDataModel` 不受此限（它们是"会增长"的消息，边写边发），
      // 所以改已有界面本来就是流式的，只有第一次建界面会静默。
      //
      // 刚下发过 part 的这一帧不报：否则界面已经出现、进度条又冒一下，看着像回退。
      if (arrived.length === 0 && stream.isInBlock && Date.now() - lastProgressAt >= PROGRESS_INTERVAL_MS) {
        lastProgressAt = Date.now()
        send("progress", { kind: "building", bytes: raw.length })
      }
    }
    if (!aborted) {
      flush(stream.close())
      // 块闭合后没有文字跟着来：把最后一份数据交出去，再结束这一轮。
      flushData()
    }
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
function actionToUserMessage(action, dataModel) {
  const name = String(action?.name ?? "")
  const context = action?.context ?? {}
  const entries = Object.entries(context)
  const detail =
    entries.length === 0
      ? "（没有附带数据）"
      : entries.map(([key, value]) => `  ${key}=${formatValue(value)}`).join("\n")

  // `dataModel` 是渲染器按协议 `rendererDataModel`（`{ version, surfaces }`）的形状带回来的
  // 数据模型。只讲这个 surface 的那一份：动作发生在哪张界面，模型改的就是哪张。
  const surfaceId = String(action?.surfaceId ?? "")
  const current = dataModel && typeof dataModel === "object" ? dataModel.surfaces?.[surfaceId] : undefined

  return [
    `用户在界面上操作了：${name}（surfaceId=${surfaceId}）。`,
    "随动作带回的数据：",
    detail,
    ...(current === undefined
      ? []
      : [
          "",
          `当前界面的数据模型（用户已经填进去的值都在这里。整份写回时必须原样保留没提到的字段，不能拿空值覆盖）：`,
          JSON.stringify(current, null, 2),
        ]),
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
