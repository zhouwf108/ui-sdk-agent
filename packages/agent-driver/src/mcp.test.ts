import { describe, expect, it, vi } from "vitest"
import { DriverError } from "./errors"
import { createMcpServer, DEFAULT_TOOLS } from "./mcp"
import type { DriverState, McpToolSpec, PageGateway } from "./types"

const IDLE: DriverState = {
  phase: "idle",
  task: null,
  depth: 0,
  run: null,
  waiting: null,
  revision: 0,
}

function fakePage(overrides: Partial<PageGateway> = {}): PageGateway {
  return {
    snapshot: async () => ({ components: [] }) as never,
    query: async () => ({ components: [] }) as never,
    act: async () => ({ ok: true, steps: [], runId: "run-1", decisions: [] }) as never,
    observe: async () => [],
    wait: async () => ({
      condition: { kind: "quiet", ms: 0 },
      elapsedMs: 0,
      matched: null,
      state: IDLE,
    }),
    task: async () => ({ open: true, label: "", depth: 1, ageMs: 0 }),
    state: () => IDLE,
    ...overrides,
  }
}

type Rpc = {
  jsonrpc: "2.0"
  id?: number
  method: string
  params?: Record<string, unknown>
}

const rpc = (method: string, params?: Record<string, unknown>, id = 1): Rpc => ({
  jsonrpc: "2.0",
  id,
  method,
  ...(params ? { params } : {}),
})

function call(server: ReturnType<typeof createMcpServer>, name: string, args = {}) {
  return server.handle(rpc("tools/call", { name, arguments: args })) as Promise<{
    jsonrpc: string
    id: number
    result?: { content: { type: string; text: string }[]; isError: boolean }
    error?: { code: number; message: string }
  }>
}

describe("createMcpServer", () => {
  it("initialize 把「先开任务」放在说明第一条", async () => {
    const server = createMcpServer({ resolvePage: () => fakePage() })
    const result = (await server.handle(rpc("initialize", { protocolVersion: "2025-06-18" }))) as {
      result: { protocolVersion: string; instructions: string; serverInfo: { name: string } }
    }
    expect(result.result.protocolVersion).toBe("2025-06-18")
    expect(result.result.serverInfo.name).toBe("ui-sdk-page")
    expect(result.result.instructions.split("\n")[1]).toContain("page_task")
  })

  it("serverInfo.version 有真实来源：显式传参优先，源码直跑不冒充发布版", async () => {
    const custom = createMcpServer({ resolvePage: () => fakePage(), version: "9.9.9" })
    const withOption = (await custom.handle(rpc("initialize", {}))) as {
      result: { serverInfo: { version: string } }
    }
    expect(withOption.result.serverInfo.version).toBe("9.9.9")

    // 打包时由 scripts/build.mjs 从 package.json 注入；在测试里没有注入，所以是 dev 标记，
    // 而不是过去写死的 "0.1.0"（那会让 /mcp 一直自报一个不存在的版本）。
    const plain = createMcpServer({ resolvePage: () => fakePage() })
    const fallback = (await plain.handle(rpc("initialize", {}))) as {
      result: { serverInfo: { version: string } }
    }
    expect(fallback.result.serverInfo.version).toBe("0.0.0-dev")
  })

  it("不认识协议版本时回自己最新的那个", async () => {
    const server = createMcpServer({ resolvePage: () => fakePage() })
    const result = (await server.handle(rpc("initialize", { protocolVersion: "1999-01-01" }))) as {
      result: { protocolVersion: string }
    }
    expect(result.result.protocolVersion).toBe("2025-06-18")
  })

  it("tools/list 列出六个默认工具，且不含 handle", async () => {
    const server = createMcpServer({ resolvePage: () => fakePage() })
    const result = (await server.handle(rpc("tools/list"))) as {
      result: { tools: { name: string; handle?: unknown }[] }
    }
    expect(result.result.tools.map((tool) => tool.name)).toEqual([
      "page_snapshot",
      "page_query",
      "page_act",
      "page_observe",
      "page_task",
      "page_wait",
    ])
    expect(result.result.tools.some((tool) => "handle" in tool)).toBe(false)
  })

  it("通知没有 id 时不回响应", async () => {
    const server = createMcpServer({ resolvePage: () => fakePage() })
    const result = await server.handle({ jsonrpc: "2.0", method: "notifications/initialized" })
    expect(result).toBeNull()
  })

  it("page_act 以 source=mcp 调用，并原样带回文本", async () => {
    const act = vi.fn(async () => ({ ok: true, steps: [{ action: "press" }], runId: "r", decisions: [] }))
    const server = createMcpServer({ resolvePage: () => fakePage({ act: act as never }) })
    const reply = await call(server, "page_act", { steps: [{ ref: "u1", action: "press" }] })
    expect(reply.result?.isError).toBe(false)
    expect(JSON.parse(reply.result?.content[0]?.text ?? "{}")).toMatchObject({ ok: true })
    expect(act).toHaveBeenCalledWith({ steps: [{ ref: "u1", action: "press" }] }, { source: "mcp" })
  })

  it("page_act 缺 steps 时按 invalid 报错，不碰页面", async () => {
    const act = vi.fn()
    const server = createMcpServer({ resolvePage: () => fakePage({ act: act as never }) })
    const reply = await call(server, "page_act", {})
    expect(reply.result?.isError).toBe(true)
    expect(reply.result?.content[0]?.text).toContain("code: invalid")
    expect(act).not.toHaveBeenCalled()
  })

  it("页面侧超时转成 isError，并保留 code", async () => {
    const server = createMcpServer({
      resolvePage: () =>
        fakePage({
          wait: async () => {
            throw new DriverError("timeout", "5 秒内没等到弹窗。")
          },
        }),
    })
    const reply = await call(server, "page_wait", { kind: "appear", ref: "dialog", timeoutMs: 5000 })
    expect(reply.result?.isError).toBe(true)
    expect(reply.result?.content[0]?.text).toContain("timeout")
    expect(reply.result?.content[0]?.text).toContain("没等到弹窗")
  })

  it("page_wait 把扁平参数拼成条件与选项", async () => {
    const wait = vi.fn(async () => ({
      condition: { kind: "value", ref: "u1", equals: "abc" },
      elapsedMs: 12,
      matched: null,
      state: IDLE,
    }))
    const server = createMcpServer({ resolvePage: () => fakePage({ wait: wait as never }) })
    await call(server, "page_wait", { kind: "value", ref: "u1", equals: "abc", timeoutMs: 900 })
    expect(wait).toHaveBeenCalledWith(
      { kind: "value", ref: "u1", equals: "abc" },
      { timeoutMs: 900 },
    )
  })

  it("没有页面时回 no-page", async () => {
    const server = createMcpServer({ resolvePage: () => null })
    const reply = await call(server, "page_snapshot")
    expect(reply.result?.isError).toBe(true)
    expect(reply.result?.content[0]?.text).toContain("no-page")
  })

  it("认证失败时工具调用被拒", async () => {
    const server = createMcpServer({
      resolvePage: () => fakePage(),
      authenticate: () => null,
    })
    const reply = await call(server, "page_snapshot")
    expect(reply.result?.isError).toBe(true)
    expect(reply.result?.content[0]?.text).toContain("denied")
  })

  it("authorize 拒绝时停在工具层，不下发页面", async () => {
    const snapshot = vi.fn()
    const server = createMcpServer({
      resolvePage: () => fakePage({ snapshot: snapshot as never }),
      authorize: (_actor, tool) => tool !== "page_snapshot",
    })
    const reply = await call(server, "page_snapshot")
    expect(reply.result?.isError).toBe(true)
    expect(snapshot).not.toHaveBeenCalled()
  })

  it("未知工具是协议错误，不是 isError", async () => {
    const server = createMcpServer({ resolvePage: () => fakePage() })
    const reply = await call(server, "page_eval")
    expect(reply.error?.code).toBe(-32602)
  })

  it("审计逐次记录工具、身份与结果", async () => {
    const audit = vi.fn()
    const server = createMcpServer({
      resolvePage: () => fakePage(),
      authenticate: () => ({ id: "tester" }),
      audit,
    })
    await call(server, "page_snapshot")
    expect(audit).toHaveBeenCalledTimes(1)
    expect(audit.mock.calls[0]?.[0]).toMatchObject({
      actor: { id: "tester" },
      tool: "page_snapshot",
      outcome: "ok",
    })
  })

  it("自定义工具整体替换默认集合", async () => {
    const custom: McpToolSpec = {
      name: "page_hello",
      description: "打招呼",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      handle: async (args, context) => ({ page: context.page === null ? "none" : "ok", args }),
    }
    const server = createMcpServer({ resolvePage: () => fakePage(), tools: [custom] })
    expect(server.tools.map((tool) => tool.name)).toEqual(["page_hello"])
    const reply = await call(server, "page_hello", { a: 1 })
    expect(JSON.parse(reply.result?.content[0]?.text ?? "{}")).toEqual({ page: "ok", args: { a: 1 } })
    expect(DEFAULT_TOOLS).toHaveLength(6)
  })
})
