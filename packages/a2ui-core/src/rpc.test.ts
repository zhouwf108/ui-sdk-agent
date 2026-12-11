import { describe, expect, it } from "vitest"
import { basicCatalog, peekValue } from "./adapter"
import type { ComponentNode } from "./adapter"
import { readNodeProps } from "./binding"
import { UI_SDK_CATALOG_ID, createUiSdkCatalog } from "./catalog/catalog"
import { toWireMessage, type A2uiOutboundMessage } from "./outbound"
import { A2uiSurfaceStore } from "./surface"
import type { A2uiIssue } from "./errors"

/**
 * 声明 `lookupCustomer` 由 agent 执行：渲染器只带签名，本地不实现。
 *
 * `not` 默认是 `rendererOnly`（只能被渲染器自己调）；agent 侧要 `callRendererFunction`
 * 调它，得先放开为 `rendererOrAgent` —— 这正好也是宿主覆写内置函数的实例。
 */
const notFunction = basicCatalog.functions.get("not")
const catalog = createUiSdkCatalog({
  functions: notFunction ? [{ ...notFunction, allowedCallers: "rendererOrAgent" }] : [],
  agentFunctions: [
    {
      name: "lookupCustomer",
      schema: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
        additionalProperties: false,
      },
      returnType: "object",
    },
  ],
})

const BUTTON = [
  { id: "root", component: "Column", children: ["btn"] },
  {
    id: "btn",
    component: "Button",
    child: "label",
    action: { functionCall: { "@call": "lookupCustomer", args: { id: "c-1" } } },
  },
  { id: "label", component: "Text", text: "Look up" },
]

function storeWithOutbound(options: { agentCallTimeoutMs?: number } = {}) {
  const outbound: A2uiOutboundMessage[] = []
  const errors: A2uiIssue[] = []
  const store = new A2uiSurfaceStore({
    ...options,
    catalogs: [catalog],
    onOutbound: (message) => {
      outbound.push(message)
    },
    onError: (issue) => errors.push(issue),
  })
  store.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, components: BUTTON },
    },
  ])
  return { store, outbound, errors }
}

/** 取按钮上已绑定的 action 闭包：点按钮就是调它。 */
function actionOf(store: A2uiSurfaceStore): () => Promise<unknown> {
  const column = store.getRoot("main")
  const button = (readNodeProps(peekValue(column!.props)).values.children as ComponentNode[])[0]
  return readNodeProps(peekValue(button.props)).values.action as () => Promise<unknown>
}

describe("双向 RPC", () => {
  it("本地没实现的函数走 agent，回填 agentFunctionResponse 后 action 才落地", async () => {
    const { store, outbound } = storeWithOutbound()

    // web_core 把 action 的返回值丢弃（值只出现在属性绑定里），
    // 所以这里断言的是"回话之前一直挂起、回话之后才 settle"。
    let settled = false
    const pending = actionOf(store)().then(() => {
      settled = true
    })
    await Promise.resolve()
    await Promise.resolve()

    expect(outbound).toHaveLength(1)
    const call = outbound[0]
    expect(call).toMatchObject({
      type: "callAgentFunction",
      surfaceId: "main",
      call: { name: "lookupCustomer", args: { id: "c-1" } },
    })
    if (call.type !== "callAgentFunction") throw new Error("unreachable")
    expect(settled).toBe(false)

    store.process([
      {
        version: "1.0",
        agentFunctionResponse: { functionCallId: call.functionCallId, value: { name: "Ada" } },
      },
    ])

    await pending
    expect(settled).toBe(true)
    store.dispose()
  })

  it("没有出站传输时立刻失败，而不是等超时", async () => {
    const errors: A2uiIssue[] = []
    const store = new A2uiSurfaceStore({ catalogs: [catalog], onError: (issue) => errors.push(issue) })
    store.process([
      {
        version: "1.0",
        createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, components: BUTTON },
      },
    ])

    await actionOf(store)()
    expect(errors.some((issue) => /no agent transport is attached/.test(issue.message))).toBe(true)
    store.dispose()
  })

  it("agent 不回话时按 agentCallTimeoutMs 超时并回报", async () => {
    const { store, errors } = storeWithOutbound({ agentCallTimeoutMs: 20 })

    await actionOf(store)()
    expect(errors.some((issue) => /timed out after 20ms/.test(issue.message))).toBe(true)
    store.dispose()
  })

  it("callRendererFunction 由 processAsync 执行，回执走 onOutbound", async () => {
    const { store, outbound } = storeWithOutbound()

    await store.processAsync([
      {
        version: "1.0",
        callRendererFunction: {
          surfaceId: "main",
          functionCallId: "rf-1",
          callFunction: { "@call": "not", catalogId: UI_SDK_CATALOG_ID, args: { value: true } },
        },
      },
    ])

    expect(outbound).toEqual([
      { type: "rendererFunctionResponse", functionCallId: "rf-1", value: false, error: undefined },
    ])
    store.dispose()
  })

  it("action 同时是语义钩子与 wire 信封，toWireMessage 还原成 1.0 协议", async () => {
    const actions: unknown[] = []
    const outbound: A2uiOutboundMessage[] = []
    const store = new A2uiSurfaceStore({
      onAction: (action) => {
        actions.push(action)
      },
      onOutbound: (message) => {
        outbound.push(message)
      },
    })
    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: UI_SDK_CATALOG_ID,
          components: [
            { id: "root", component: "Column", children: ["btn"] },
            { id: "btn", component: "Button", child: "label", action: { event: { name: "submit" } } },
            { id: "label", component: "Text", text: "Go" },
          ],
        },
      },
    ])

    await (actionOf(store)() as Promise<unknown>)

    expect(actions).toHaveLength(1)
    expect(outbound).toHaveLength(1)
    expect(outbound[0]).toMatchObject({ type: "action", action: { name: "submit" } })

    const wire = toWireMessage(outbound[0]) as { version: string; action: Record<string, unknown> }
    expect(wire.version).toBe("1.0")
    expect(wire.action.name).toBe("submit")
    store.dispose()
  })

  it("toWireMessage 的 callAgentFunction / rendererFunctionResponse / error 形态", () => {
    expect(
      toWireMessage({
        type: "callAgentFunction",
        surfaceId: "main",
        functionCallId: "f-1",
        call: { name: "lookupCustomer", catalogId: "basic", args: { id: "c-1" } },
      }),
    ).toEqual({
      version: "1.0",
      callAgentFunction: {
        surfaceId: "main",
        functionCallId: "f-1",
        callFunction: { "@call": "lookupCustomer", catalogId: "basic", args: { id: "c-1" } },
      },
    })

    expect(
      toWireMessage({ type: "rendererFunctionResponse", functionCallId: "rf-1", error: { code: "X", message: "boom" } }),
    ).toEqual({
      version: "1.0",
      rendererFunctionResponse: { functionCallId: "rf-1", error: { code: "X", message: "boom" } },
    })

    expect(toWireMessage({ type: "error", code: "VALIDATION_FAILED", message: "bad", surfaceId: "main" })).toEqual({
      version: "1.0",
      error: { code: "VALIDATION_FAILED", message: "bad", surfaceId: "main" },
    })
  })
})
