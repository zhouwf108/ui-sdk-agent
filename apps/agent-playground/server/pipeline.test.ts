// @vitest-environment node
/**
 * 服务端管线自测：脚本模型 → prompt → 流式解析 → 消息。
 *
 * 为什么用脚本模型而不是真模型：这条测试要证明的是**管线**成立（catalog 协商、prompt 能生成、
 * 解析器接受输出、动作轮能改已有界面），它不该依赖网络和额度。真模型那条由 `/api/chat`
 * 的手工验证覆盖。
 */
import { describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID, defineCatalog } from "@ui-sdk-a2ui/core"
import { chatCatalogSpec } from "../shared/chat-catalog.mjs"
import { negotiateCatalogs } from "./catalogs.mjs"
import { Conversations, surfaceInventory } from "./conversation.mjs"
import { scriptedModel, turnOutput } from "./scenarios.mjs"
import { runTurn } from "./turn.mjs"

const chat = defineCatalog(chatCatalogSpec)

/** 渲染器会发的那一份能力声明（只内联自建 catalog）。 */
const capabilities = {
  "1.0": {
    supportedCatalogIds: [UI_SDK_CATALOG_ID, chat.id],
    inlineCatalogs: [chat.toJson()],
  },
}

function connected() {
  const { catalogs } = negotiateCatalogs(capabilities)
  const conversations = new Conversations()
  const session = conversations.open("test", catalogs)
  const events: { event: string; data: unknown }[] = []
  return {
    catalogs,
    session,
    events,
    send: (event: string, data: unknown) => events.push({ event, data }),
  }
}

function parts(events: { event: string; data: unknown }[]) {
  return events.filter((item) => item.event === "part").map((item) => item.data as Record<string, unknown>)
}

function messages(events: { event: string; data: unknown }[]) {
  return parts(events)
    .filter((part) => part.kind === "a2ui")
    .flatMap((part) => part.messages as Record<string, any>[])
}

describe("服务端管线", () => {
  it("协商出的 catalog 包含 basic 与自建两个", () => {
    const { catalogs } = connected()
    expect(catalogs.map((catalog) => catalog.id)).toEqual([UI_SDK_CATALOG_ID, chat.id])
    expect([...catalogs[1].components.keys()].sort()).toEqual(["OptionChips", "StatGrid"])
  })

  it("一句话进来，出去的是解析过的 A2UI 消息，不是模型原文", async () => {
    const { catalogs, session, events, send } = connected()

    await runTurn({
      session,
      catalogs,
      model: scriptedModel(),
      modelName: "scripted",
      turn: { kind: "chat", text: "帮我做个差旅报销单" },
      send,
    })

    const created = messages(events).filter((message) => message.createSurface)
    expect(created).toHaveLength(1)
    expect(created[0].createSurface.surfaceId).toBe("expense-1")
    expect(created[0].createSurface.catalogId).toBe(UI_SDK_CATALOG_ID)

    // 文本块是散文，不含 `<a2ui-json>` 标签（标签已经被解析器吃掉）。
    const text = parts(events)
      .filter((part) => part.kind === "text")
      .map((part) => part.text)
      .join("")
    expect(text).toContain("差旅报销")
    expect(text).not.toContain("a2ui-json")

    expect(events.at(-1)?.event).toBe("done")
    expect(session.surfaces.has("expense-1")).toBe(true)
  })

  it("文字是边收边发的：同一段散文分成多个 text part", async () => {
    const { catalogs, session, events, send } = connected()

    await runTurn({
      session,
      catalogs,
      model: scriptedModel(),
      modelName: "scripted",
      turn: { kind: "chat", text: "帮我做个差旅报销单" },
      send,
    })

    const text = parts(events).filter((part) => part.kind === "text")
    // 脚本模型按 28 字一片吐，散文因此会被拆成多条 —— 这正是真模型在浏览器里的表现。
    expect(text.length).toBeGreaterThan(1)
    expect(text.map((part) => String(part.text)).join("")).toContain("差旅报销")
  })

  it("界面块闭合前就报字节进度：那十几秒在界面上不该是静止的", async () => {
    const { catalogs, session, events, send } = connected()
    const raw = turnOutput({ kind: "chat", text: "帮我做个差旅报销单", sequence: 1 })
    const open = "<a2ui-json>\n"
    const bodyStart = raw.indexOf(open) + open.length
    const body = raw.slice(bodyStart)

    const model = {
      ...scriptedModel(),
      async *stream() {
        // 先一小段散文 + 开标签，然后按 120 字切块内容：块内每次 feed 都没有 part 可发，
        // 因为 `createSurface` 要整条闭合、整树校验通过才下发。
        yield raw.slice(0, bodyStart)
        for (let i = 0; i < body.length; i += 120) yield body.slice(i, i + 120)
      },
    }

    await runTurn({
      session,
      catalogs,
      model: model as never,
      modelName: "custom",
      turn: { kind: "chat", text: "帮我做个差旅报销单" },
      send,
    })

    const progress = events
      .filter((item) => item.event === "progress")
      .map((item) => item.data as { kind: string; bytes: number })
    expect(progress.length).toBeGreaterThan(0)
    expect(progress[0].kind).toBe("building")
    expect(progress[0].bytes).toBeGreaterThan(0)

    // 进度必须早于界面到达：前端正是靠这个先后把"等待首字"换成"正在写界面"。
    const firstProgress = events.findIndex((item) => item.event === "progress")
    const firstA2ui = events.findIndex((item) => item.event === "part" && (item.data as { kind: string }).kind === "a2ui")
    expect(firstA2ui).toBeGreaterThan(-1)
    expect(firstProgress).toBeLessThan(firstA2ui)
  })

  it("增长中的 updateDataModel 只交最终值：空帧不会到达渲染器", async () => {
    const { catalogs, session, events, send } = connected()
    await runTurn({
      session,
      catalogs,
      model: scriptedModel(),
      modelName: "scripted",
      turn: { kind: "chat", text: "帮我做个差旅报销单" },
      send,
    })

    // 一条 updateDataModel 按块喂：`value` 先从 `{}` 长到两个键，解析器会为每一截发一帧。
    const raw = [
      "<a2ui-json>",
      JSON.stringify([
        {
          version: "1.0",
          updateDataModel: { surfaceId: "expense-1", value: { status: "EXP-2026-0417", amount: "1280" } },
        },
      ]),
      "</a2ui-json>",
    ].join("\n")
    const model = {
      ...scriptedModel(),
      async *stream() {
        for (let i = 0; i < raw.length; i += 18) yield raw.slice(i, i + 18)
      },
    }

    events.length = 0
    await runTurn({
      session,
      catalogs,
      model: model as never,
      modelName: "custom",
      turn: { kind: "action", action: { surfaceId: "expense-1", name: "submit-expense" } },
      send,
    })

    const updated = messages(events).filter((message) => message.updateDataModel)
    expect(updated).toHaveLength(1)
    expect(updated[0].updateDataModel.value).toEqual({ status: "EXP-2026-0417", amount: "1280" })
  })

  it("动作回来时改已有界面：不新建 surface，只发 updateDataModel", async () => {
    const { catalogs, session, events, send } = connected()
    const model = scriptedModel()

    await runTurn({
      session,
      catalogs,
      model,
      modelName: "scripted",
      turn: { kind: "chat", text: "帮我做个差旅报销单" },
      send,
    })

    events.length = 0
    await runTurn({
      session,
      catalogs,
      model,
      modelName: "scripted",
      turn: { kind: "action", action: { surfaceId: "expense-1", name: "submit-expense", context: { amount: "1280" } } },
      send,
    })

    const out = messages(events)
    expect(out.some((message) => message.createSurface)).toBe(false)
    // 同一块里的 `updateDataModel` 只在块闭合时发最终一份：解析器其实会在值每长一截时
    // 发一帧（`DirectJsonResponseStream` 对 growing 消息的处理），但中间帧到了渲染器那边
    // 就是"数据模型被清空又逐键长回"，`@checks` 会在空帧上报 EXPRESSION_ERROR。
    // 份数是这条规则的判据：多一份就说明缓冲没生效。
    const updated = out.filter((message) => message.updateDataModel)
    expect(updated).toHaveLength(1)
    expect(updated[0].updateDataModel).toMatchObject({ surfaceId: "expense-1", path: "/status" })
    expect(String(updated[0].updateDataModel.value)).toContain("EXP-2026-0417")
  })

  it("动作里带着数据模型：模型能看到用户已经填好的值", async () => {
    const { catalogs, session, events, send } = connected()
    const prompts: { role: string; content: string }[][] = []
    const base = scriptedModel()
    const model = {
      ...base,
      async *stream(messages: { role: string; content: string }[], options = {}) {
        prompts.push(messages)
        yield* base.stream(messages as never, options)
      },
    }

    await runTurn({
      session,
      catalogs,
      model: model as never,
      modelName: "capture",
      turn: {
        kind: "action",
        action: { surfaceId: "chat-1", name: "removeDictItem", context: { index: 0 } },
        // 渲染器按 `createSurface.sendDataModel` 带回的那份（协议里 rendererDataModel 的形状）。
        dataModel: {
          version: "1.0",
          surfaces: {
            "chat-1": {
              dict: { code: "sys_user_sex" },
              items: [
                { label: "男", value: "1" },
                { label: "女", value: "2" },
              ],
            },
          },
        },
      },
      send,
    })

    const user = prompts.at(-1)?.at(-1)
    expect(user?.content).toContain("removeDictItem")
    expect(user?.content).toContain('"男"')
    // 关键：没被这个动作提到的行也在里面，模型整份写回时才有东西可保留。
    expect(user?.content).toContain('"女"')
    expect(events.length).toBeGreaterThan(0)
  })

  it("动作没带数据模型时，不编一段空快照给模型", async () => {
    const { catalogs, session, send } = connected()
    const prompts: { role: string; content: string }[][] = []
    const base = scriptedModel()
    const model = {
      ...base,
      async *stream(messages: { role: string; content: string }[], options = {}) {
        prompts.push(messages)
        yield* base.stream(messages as never, options)
      },
    }

    await runTurn({
      session,
      catalogs,
      model: model as never,
      modelName: "capture",
      turn: { kind: "action", action: { surfaceId: "chat-1", name: "cancel" } },
      send,
    })

    const user = prompts.at(-1)?.at(-1)
    expect(user?.content).toContain("（没有附带数据）")
    expect(user?.content).not.toContain("当前界面的数据模型")
  })

  it("自建 catalog 的场景真的产出了自建组件，且 surface 用的就是那个 catalogId", async () => {
    const { catalogs, session, events, send } = connected()

    await runTurn({
      session,
      catalogs,
      model: scriptedModel(),
      modelName: "scripted",
      turn: { kind: "chat", text: "看看本周经营数据" },
      send,
    })

    const created = messages(events).filter((message) => message.createSurface)
    const custom = created.find((message) => message.createSurface.catalogId === chat.id)
    expect(custom, "没有产出自建 catalog 的 surface").toBeTruthy()
    expect(custom!.createSurface.components[0].component).toBe("StatGrid")
  })

  it("每轮的 surfaceId 唯一，界面清单进得了下一轮的 prompt", async () => {
    const { catalogs, session, events, send } = connected()
    const model = scriptedModel()

    for (const text of ["帮我做个差旅报销单", "我要请假三天"]) {
      events.length = 0
      await runTurn({ session, catalogs, model, modelName: "scripted", turn: { kind: "chat", text }, send })
      const created = messages(events).filter((message) => message.createSurface)
      expect(created.length).toBeGreaterThan(0)
    }

    const inventory = surfaceInventory(session)
    expect(inventory).toContain("expense-1")
    expect(inventory).toContain("leave-2")
  })

  it("模型写坏的块不会炸掉整轮（afterRejectedBlock: continue）", async () => {
    const { catalogs, session, events, send } = connected()
    // 模型最常见的"坏"：发明一个不存在的组件名。整块被拒，但前后文字照常显示。
    const broken = {
      ...scriptedModel(),
      async *stream() {
        // 一段文字 + 一个坏块，分三段吐出来，和真模型一样不是一口气到的。
        yield "先说一句。\n<a2ui-json>\n"
        yield JSON.stringify([
          {
            version: "1.0",
            createSurface: {
              surfaceId: "x",
              catalogId: UI_SDK_CATALOG_ID,
              components: [{ id: "root", component: "NotARealComponent" }],
            },
          },
        ])
        yield "\n</a2ui-json>\n"
      },
    }

    await runTurn({
      session,
      catalogs,
      model: broken as never,
      modelName: "broken",
      turn: { kind: "chat", text: "随便" },
      send,
    })

    const errors = parts(events).filter((part) => part.kind === "error")
    expect(errors.length).toBeGreaterThan(0)
    expect(String(errors[0].message)).toContain("NotARealComponent")
    // 文字部分照常显示，整轮以 done 收尾。
    expect(parts(events).some((part) => part.kind === "text")).toBe(true)
    expect(events.at(-1)?.event).toBe("done")
    expect(session.surfaces.size).toBe(0)
  })
})
