/// <reference types="node" />
import { createServer, type Server } from "node:http"
import { afterEach, describe, expect, it, vi } from "vitest"
import { connectRemotePage } from "./remote"
import type { DriverState } from "./types"

let server: Server | undefined

afterEach(async () => {
  await new Promise<void>((resolve) => {
    if (!server) {
      return resolve()
    }
    server.close(() => resolve())
    server = undefined
  })
})

type Handler = (
  body: { method: string; args?: unknown; target?: string },
  request: { authorization?: string },
) => { status: number; body: unknown }

async function listen(handler: Handler) {
  const http = createServer(async (request, response) => {
    let raw = ""
    for await (const chunk of request) {
      raw += chunk
    }
    const parsed = JSON.parse(raw || "{}")
    const result = handler(parsed, { authorization: request.headers.authorization })
    response.writeHead(result.status, { "content-type": "application/json" })
    response.end(JSON.stringify(result.body))
  })
  server = http
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve))
  const address = http.address()
  const port = typeof address === "object" && address ? address.port : 0
  return `http://127.0.0.1:${port}/agent`
}

describe("connectRemotePage", () => {
  it("把每个方法映射成一条 POST，并带回结果", async () => {
    const seen: string[] = []
    const url = await listen((body) => {
      seen.push(body.method)
      return { status: 200, body: { ok: true, result: { method: body.method } } }
    })
    const page = connectRemotePage({ url })

    await expect(page.snapshot()).resolves.toEqual({ method: "snapshot" })
    await expect(page.query({ text: "张三" })).resolves.toEqual({ method: "query" })
    await expect(page.observe({ clear: true })).resolves.toEqual({ method: "observe" })
    await expect(page.task("begin", "加用户")).resolves.toEqual({ method: "task" })
    // act / task 之后会顺手读一次状态，但它是后台补的
    await vi.waitFor(() => expect(seen).toContain("state"))
    expect(seen.slice(0, 4)).toEqual(["snapshot", "query", "observe", "task"])
  })

  it("token 走 Authorization 头，target 进请求体", async () => {
    let auth: string | undefined
    let target: string | undefined
    const url = await listen((body, request) => {
      auth = request.authorization
      target = body.target
      return { status: 200, body: { ok: true, result: null } }
    })
    const page = connectRemotePage({ url, token: "t0ken", target: "users" })
    await page.snapshot()
    expect(auth).toBe("Bearer t0ken")
    expect(target).toBe("users")
  })

  it("页面错误按原 code 还原", async () => {
    const url = await listen(() => ({
      status: 200,
      body: { ok: false, error: { code: "needs-person", message: "这一步需要人确认。" } },
    }))
    const page = connectRemotePage({ url })
    await expect(page.act({ steps: [] })).rejects.toMatchObject({
      code: "needs-person",
      message: "这一步需要人确认。",
    })
  })

  it("HTTP 状态映射成稳定 code", async () => {
    const url = await listen(() => ({ status: 401, body: { error: "缺少 token" } }))
    const page = connectRemotePage({ url })
    await expect(page.snapshot()).rejects.toMatchObject({ code: "denied" })
  })

  it("连不上桥时是 no-page，不是 TypeError", async () => {
    const page = connectRemotePage({ url: "http://127.0.0.1:1/agent", timeoutMs: 500 })
    await expect(page.snapshot()).rejects.toMatchObject({ code: "no-page" })
  })

  it("state 返回最后一次已知值", async () => {
    const state: DriverState = {
      phase: "busy",
      task: null,
      depth: 0,
      run: null,
      waiting: null,
      revision: 3,
    }
    const url = await listen((body) =>
      body.method === "state"
        ? { status: 200, body: { ok: true, result: state } }
        : { status: 200, body: { ok: true, result: { ok: true } } },
    )
    const page = connectRemotePage({ url })
    expect(page.state().revision).toBe(0)
    await page.act({ steps: [] })
    await vi.waitFor(() => {
      expect(page.state().revision).toBe(3)
    })
  })
})
