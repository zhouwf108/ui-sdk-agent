import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { afterEach, describe, expect, it } from "vitest"
import { createHttpMcpServer, createMcpHttpHandler } from "./mcp-http"
import type { HttpMcpHandle } from "./mcp-http"
import type { DriverState, PageGateway } from "./types"

const IDLE: DriverState = {
  phase: "idle",
  task: null,
  depth: 0,
  run: null,
  waiting: null,
  revision: 0,
}

function fakePage(): PageGateway {
  return {
    snapshot: async () => [{ ref: "c1", component: "button", actions: ["press"], label: "保存" }] as never,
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
  }
}

const handles: HttpMcpHandle[] = []

afterEach(async () => {
  for (const handle of handles.splice(0)) {
    await handle.close()
  }
})

async function start(overrides: Partial<Parameters<typeof createHttpMcpServer>[0]> = {}) {
  const handle = createHttpMcpServer({
    host: "127.0.0.1",
    port: 0,
    resolvePage: () => fakePage(),
    ...overrides,
  })
  handles.push(handle)
  const address = await handle.listen()
  const url = `http://127.0.0.1:${address.port}${address.path}`
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    })
  return { handle, url, post }
}

const rpc = (method: string, params?: Record<string, unknown>, id: number | undefined = 1) => ({
  jsonrpc: "2.0",
  ...(id === undefined ? {} : { id }),
  method,
  ...(params === undefined ? {} : { params }),
})

describe("MCP over HTTP", () => {
  it("initializes and issues a session id", async () => {
    const { post } = await start()
    const response = await post(rpc("initialize", { protocolVersion: "2025-06-18" }))
    expect(response.status).toBe(200)
    const session = response.headers.get("mcp-session-id")
    expect(session).toMatch(/^mcp-/)
    const body = (await response.json()) as { result: { protocolVersion: string; tools: unknown } }
    expect(body.result.protocolVersion).toBe("2025-06-18")
  })

  it("lists the six default tools", async () => {
    const { post } = await start()
    const response = await post(rpc("tools/list"))
    const body = (await response.json()) as { result: { tools: Array<{ name: string }> } }
    expect(body.result.tools.map((tool) => tool.name)).toEqual([
      "page_snapshot",
      "page_query",
      "page_act",
      "page_observe",
      "page_task",
      "page_wait",
    ])
  })

  it("runs a tool call through the page gateway", async () => {
    const { post } = await start()
    const response = await post(rpc("tools/call", { name: "page_snapshot", arguments: {} }))
    const body = (await response.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> }
    }
    expect(body.result.isError).toBe(false)
    expect(JSON.parse(body.result.content[0].text)[0].label).toBe("保存")
  })

  it("answers notifications with 202 and no body", async () => {
    const { post } = await start()
    const response = await post({ jsonrpc: "2.0", method: "notifications/initialized" })
    expect(response.status).toBe(202)
    expect(await response.text()).toBe("")
  })

  it("streams the response when the client accepts SSE", async () => {
    const { post } = await start()
    const response = await post(rpc("ping"), { accept: "text/event-stream" })
    expect(response.headers.get("content-type")).toContain("text/event-stream")
    const text = await response.text()
    expect(text.startsWith("event: message\ndata: ")).toBe(true)
    expect(JSON.parse(text.slice("event: message\ndata: ".length).trim()).result).toEqual({})
  })

  it("rejects an unknown session and accepts a known one", async () => {
    const { post } = await start()
    const first = await post(rpc("initialize", { protocolVersion: "2025-06-18" }))
    const session = first.headers.get("mcp-session-id") ?? ""

    const known = await post(rpc("tools/list"), { "mcp-session-id": session })
    expect(known.status).toBe(200)

    const stale = await post(rpc("tools/list"), { "mcp-session-id": "mcp-nope" })
    expect(stale.status).toBe(404)
  })

  it("passes the bearer token to authenticate and refuses without it", async () => {
    const seen: Array<string | undefined> = []
    const { post } = await start({
      authenticate: (request) => {
        seen.push(request.token)
        return request.token === "secret" ? { id: "tester" } : null
      },
    })

    const denied = await post(rpc("tools/call", { name: "page_snapshot", arguments: {} }))
    expect(seen.at(-1)).toBeUndefined()
    const deniedBody = (await denied.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> }
    }
    expect(deniedBody.result.isError).toBe(true)
    expect(deniedBody.result.content[0].text).toContain("code: denied")

    const allowed = await post(
      rpc("tools/call", { name: "page_snapshot", arguments: {} }),
      { authorization: "Bearer secret" },
    )
    expect(seen.at(-1)).toBe("secret")
    expect(((await allowed.json()) as { result: unknown }).result).toBeTruthy()
  })

  it("guards transport edges: method, content type, origin, body size", async () => {
    const { url, post } = await start({ origins: ["http://ok.test"], maxBodyBytes: 64 })

    const get = await fetch(url)
    expect(get.status).toBe(405)
    expect(get.headers.get("allow")).toBe("POST, OPTIONS")

    const wrongType = await fetch(url, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })
    expect(wrongType.status).toBe(415)

    const foreign = await post(rpc("tools/list"), { origin: "http://bad.test" })
    expect(foreign.status).toBe(403)

    const big = await post(rpc("tools/list", { pad: "x".repeat(200) }))
    expect(big.status).toBe(413)
  })

  it("refuses to bind a non-loopback host without authenticate", () => {
    expect(() =>
      createHttpMcpServer({ host: "0.0.0.0", port: 0, resolvePage: () => fakePage() }),
    ).toThrow(/authenticate/)
  })

  it("mounts on an http server it does not own", async () => {
    const handler = createMcpHttpHandler({ path: "/mcp", resolvePage: () => fakePage() })
    const http = createServer((request, response) => {
      void handler.handle(request, response)
    })
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()))
    const port = (http.address() as AddressInfo).port

    try {
      const response = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(rpc("tools/list")),
      })
      const body = (await response.json()) as { result: { tools: unknown[] } }
      expect(response.status).toBe(200)
      expect(body.result.tools).toHaveLength(6)
    } finally {
      http.closeIdleConnections()
      await new Promise<void>((resolve) => http.close(() => resolve()))
      await handler.close()
    }
  })
})
