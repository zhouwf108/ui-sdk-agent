/**
 * 前端闭环自测：一条 SSE 事件流进来，`turns` 里出现 surface 锚点，DOM 里真的渲染出组件。
 *
 * 为什么值得测：这一层最容易"看着对、其实错" —— 消息进了 store 但锚点没挂（界面空白），
 * 或者锚点挂了但 store 里没有树（挂载时空壳）。用真 Vue 挂载 + 假传输，两头都盖到。
 *
 * 不 mock 渲染器：`a2ui` 是真实例，basic catalog 的组件是真实组件。真正被替换掉的只有
 * `postStream` —— 也就是"网络那一段"，因为它正是服务端测试负责的部分。
 */
import { createApp, nextTick, type App } from "vue"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/vue"
import { a2ui } from "./a2ui"
import { handleError, handleOutbound, issues, resetConversation, sendMessage, turns } from "./chat"
import ChatView from "./ChatView.vue"

/** `vi.mock` 的工厂在导入时就会跑，所以假函数得先用 `vi.hoisted` 抬上来。 */
const { postStream } = vi.hoisted(() => ({ postStream: vi.fn() }))
vi.mock("../../app/transport", () => ({ postStream }))

type Scripted = { event: string; data: unknown }

/** 让 `postStream` 按脚本逐条回调，形状和 `server/turn.mjs` 发出的一致。 */
function script(events: Scripted[]): void {
  postStream.mockImplementation(async (_path: string, _body: unknown, onEvent: (event: string, data: unknown) => void) => {
    for (const item of events) onEvent(item.event, item.data)
  })
}

/** 一张最小的 basic surface：一个 Column，两个绑到数据模型的 Text。 */
const surface = {
  version: "1.0",
  createSurface: {
    surfaceId: "chat-1",
    catalogId: UI_SDK_CATALOG_ID,
    dataModel: { title: "上海 3 天 · 差旅报销", status: "" },
    components: [
      { id: "root", component: "Column", children: ["head", "state"] },
      { id: "head", component: "Text", text: { "@path": "/title" } },
      { id: "state", component: "Text", variant: "caption", text: { "@path": "/status" } },
    ],
  },
}

let app: App | null = null
let host: HTMLElement

beforeEach(() => {
  resetConversation()
  host = document.createElement("div")
  document.body.appendChild(host)

  app = createApp(ChatView)
  // `A2uiSurface` 从注入里取 store 和注册表，所以必须把渲染器当插件装上去。
  app.use(a2ui)
  app.mount(host)
})

afterEach(() => {
  app?.unmount()
  app = null
  host.remove()
  postStream.mockReset()
})

describe("对话闭环", () => {
  it("一句话进来：文本块 + surface 锚点，且组件真的渲染到 DOM", async () => {
    script([
      { event: "meta", data: { model: "scripted", promptBytes: 2048, catalogs: [], surfaces: [], reset: false } },
      { event: "part", data: { kind: "text", text: "搭好了，金额那栏可以直接改。" } },
      { event: "part", data: { kind: "a2ui", messages: [surface] } },
      { event: "done", data: { ok: true, surfaces: ["chat-1"] } },
    ])

    await sendMessage("帮我做个差旅报销单")
    await nextTick()

    expect(postStream).toHaveBeenCalledTimes(1)
    expect(postStream.mock.calls[0][0]).toBe("/api/chat")

    const assistant = turns.at(-1)!
    expect(assistant.status).toBe("done")
    expect(assistant.model).toBe("scripted")
    expect(assistant.blocks).toEqual([
      { type: "text", text: "搭好了，金额那栏可以直接改。" },
      { type: "surface", surfaceId: "chat-1" },
    ])

    expect(host.textContent).toContain("搭好了，金额那栏可以直接改。")
    // surface 在 store 里，也在 DOM 里：绑定到数据模型的标题渲染出了真实值。
    expect(a2ui.store.surfaceIds).toEqual(["chat-1"])
    expect(host.textContent).toContain("上海 3 天 · 差旅报销")
  })

  it("生成中只露出已打出的字并挂光标，不会把一批到达的字整段贴上去", async () => {
    // 上游一次给了 20 多字，但请求还没结束：这正是"一批一起到"的那一刻。
    // 所以这里手动控制 `postStream` 什么时候 resolve，而不是直接给 `done`。
    const full = "这一句会逐字出现，不该一次贴上来。"
    let release = (): void => {}
    postStream.mockImplementation(
      (_path: string, _body: unknown, onEvent: (event: string, data: unknown) => void) =>
        new Promise<void>((resolve) => {
          onEvent("part", { kind: "text", text: full })
          release = resolve
        }),
    )

    const running = sendMessage("随便说点")
    try {
      await nextTick()

      const answer = host.querySelector(".answer") as HTMLElement
      expect(answer, "没有渲染出文字块").toBeTruthy()
      expect(answer.querySelector(".caret"), "生成中应该有光标").toBeTruthy()
      expect(answer.textContent!.length).toBeLessThan(full.length)
    } finally {
      // 断言失败也要把请求收尾，否则 `busy` 一直为真，后面每条用例都跑不动。
      release()
      await running
    }

    await nextTick()

    // 这一轮结束后不再截断，光标也撤掉 —— 已完成的内容不该继续慢慢打。
    const settled = host.querySelector(".answer") as HTMLElement
    expect(settled.textContent).toBe(full)
    expect(settled.querySelector(".caret")).toBeNull()
  })

  it("同一个字段的渐进更新只算一处，界面停在最后一个值", async () => {
    script([
      { event: "part", data: { kind: "a2ui", messages: [surface] } },
      // 解析器对 `updateDataModel` 会先发增长的、块闭合时再发完整的：这里模拟那两次。
      {
        event: "part",
        data: { kind: "a2ui", messages: [{ version: "1.0", updateDataModel: { surfaceId: "chat-1", path: "/status", value: "已提" } }] },
      },
      {
        event: "part",
        data: {
          kind: "a2ui",
          messages: [{ version: "1.0", updateDataModel: { surfaceId: "chat-1", path: "/status", value: "已提交 · EXP-2026-0417" } }],
        },
      },
      { event: "done", data: { ok: true, surfaces: ["chat-1"] } },
    ])

    await sendMessage("提交")
    await nextTick()

    const assistant = turns.at(-1)!
    expect(assistant.updates).toBe(1)
    expect(assistant.blocks).toEqual([{ type: "surface", surfaceId: "chat-1" }])
    expect(host.textContent).toContain("已提交 · EXP-2026-0417")
  })

  it("模型写坏一块：红字提示，界面照常留着上一轮", async () => {
    script([
      { event: "part", data: { kind: "a2ui", messages: [surface] } },
      { event: "part", data: { kind: "error", code: "VALIDATION_ERROR", message: "Unknown component type 'Foo'" } },
      { event: "done", data: { ok: true, surfaces: ["chat-1"] } },
    ])

    await sendMessage("再来一张")
    await nextTick()

    const assistant = turns.at(-1)!
    expect(assistant.blocks.some((block) => block.type === "notice")).toBe(true)
    expect(host.textContent).toContain("VALIDATION_ERROR")
    expect(a2ui.store.surfaceIds).toEqual(["chat-1"])
  })

  it("同一条渲染错误只占一条：流式里每帧重报的 `@checks` 不会刷满面板", () => {
    const issue = { code: "EXPRESSION_ERROR", message: "Validation failed for function 'required'", surfaceId: "chat-1" }
    handleError(issue)
    handleError({ ...issue })
    expect(issues).toHaveLength(1)

    // 不同的码或不同的 surface 是另一件事，各自留一条。
    handleError({ ...issue, code: "INTEGRITY_ERROR" })
    handleError({ ...issue, surfaceId: "chat-2" })
    expect(issues).toHaveLength(3)
  })
})

describe("双向 RPC", () => {
  it("callAgentFunction 转发出去的是协议原文，不是包内归一化的 { name, args }", async () => {
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ value: { city: "上海", total: 60_000, used: 30_000, available: 30_000 } }),
    }))
    vi.stubGlobal("fetch", fetchMock)
    const processed = vi.spyOn(a2ui, "process")

    // 出站消息是 `@ui-sdk-a2ui/core` 归一过的那一份：函数名在 `call.name` 上。
    await handleOutbound({
      type: "callAgentFunction",
      surfaceId: "chat-1",
      functionCallId: "f-1",
      call: { name: "queryBudget", args: { city: "上海" } },
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }]
    expect(url).toBe("/api/agent-function")
    const body = JSON.parse(init.body) as Record<string, any>
    // 发给 agent 的必须是 1.0 的信封：`callFunction["@call"]`。这里写平铺的 `@call`，
    // 服务端就会把函数名读成空，表现是「UNKNOWN_FUNCTION (空)」。
    expect(body.message.callAgentFunction).toMatchObject({
      surfaceId: "chat-1",
      functionCallId: "f-1",
      callFunction: { "@call": "queryBudget", args: { city: "上海" } },
    })

    // 回执用同一个 functionCallId 结掉挂起调用。
    expect(processed).toHaveBeenCalledWith([
      {
        version: "1.0",
        agentFunctionResponse: {
          functionCallId: "f-1",
          value: { city: "上海", total: 60_000, used: 30_000, available: 30_000 },
        },
      },
    ])

    processed.mockRestore()
    vi.unstubAllGlobals()
  })

  it("服务端失败时把 error 原样结回挂起调用", async () => {
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ error: { code: "UNKNOWN_FUNCTION", message: "agent 侧没有实现函数 noSuch" } }),
    }))
    vi.stubGlobal("fetch", fetchMock)
    const processed = vi.spyOn(a2ui, "process")

    await handleOutbound({
      type: "callAgentFunction",
      surfaceId: "chat-1",
      functionCallId: "f-2",
      call: { name: "noSuch", args: {} },
    })

    expect(processed).toHaveBeenCalledWith([
      {
        version: "1.0",
        agentFunctionResponse: { functionCallId: "f-2", error: { code: "UNKNOWN_FUNCTION", message: "agent 侧没有实现函数 noSuch" } },
      },
    ])

    processed.mockRestore()
    vi.unstubAllGlobals()
  })
})
