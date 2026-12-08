/// <reference types="node" />
import { WebSocket } from "ws"
import { afterEach, describe, expect, it } from "vitest"
import { createBridgeServer } from "./bridge-server"
import type { BridgeServer, BridgeServerOptions } from "./types"

let running: BridgeServer | undefined
let client: WebSocket | undefined

afterEach(async () => {
  client?.terminate()
  client = undefined
  await running?.close()
  running = undefined
})

async function waitOpen(socket: WebSocket): Promise<void> {
  if (socket.readyState === WebSocket.OPEN) {
    return
  }
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve())
    socket.once("error", reject)
  })
}

async function start(options: Partial<BridgeServerOptions> = {}) {
  const server = createBridgeServer({ host: "127.0.0.1", port: 0, origins: [], ...options })
  const { port } = await server.listen()
  running = server
  return { server, port }
}

function post(port: number, body: unknown, headers: Record<string, string> = {}) {
  return fetch(`http://127.0.0.1:${port}/agent`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  })
}

/** 连上桥并按脚本应答：ready 自我介绍，其余原样回一句结果。 */
async function connect(port: number, token: string, reply: (call: any) => unknown) {
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/__agent${token ? `?token=${token}` : ""}`,
  )
  client = socket
  await waitOpen(socket)
  socket.send(
    JSON.stringify({ type: "ready", url: "http://localhost:5173/users", title: "用户管理" }),
  )
  socket.on("message", (raw) => {
    const call = JSON.parse(String(raw))
    socket.send(JSON.stringify({ id: call.id, ok: true, result: reply(call) }))
  })
  // ready 是异步到达的，等一拍让服务端记下 URL
  await new Promise((resolve) => setTimeout(resolve, 20))
  return socket
}

describe("createBridgeServer", () => {
  it("没有页面时 POST 回 503", async () => {
    const { port } = await start()
    const response = await post(port, { method: "snapshot" })
    expect(response.status).toBe(503)
  })

  it("页面连上后转发调用并带回结果", async () => {
    const { server, port } = await start()
    await connect(port, "", (call) => ({ echo: call.method }))

    const response = await post(port, { method: "snapshot" })
    const payload = (await response.json()) as { ok: boolean; result: unknown }
    expect(payload.ok).toBe(true)
    expect(payload.result).toEqual({ echo: "snapshot" })
    expect(server.status.pages[0]?.url).toBe("http://localhost:5173/users")
  })

  it("按 URL 片段挑页面", async () => {
    const { server, port } = await start()
    await connect(port, "", (call) => ({ at: "users", method: call.method }))

    const response = await post(port, { target: "users", method: "act", args: { steps: [] } })
    const payload = (await response.json()) as { ok: boolean; result: { at: string } }
    expect(payload.result.at).toBe("users")
    expect(server.status.pages).toHaveLength(1)
  })

  it("token 不对时 POST 回 401", async () => {
    const { port } = await start({ token: "s3cret" })
    const response = await post(port, { method: "snapshot" })
    expect(response.status).toBe(401)
  })

  it("token 不对时升级被拒", async () => {
    const { port } = await start({ token: "s3cret" })
    const socket = new WebSocket(`ws://127.0.0.1:${port}/__agent?token=wrong`)
    client = socket
    await expect(
      new Promise((resolve, reject) => {
        socket.once("open", resolve)
        socket.once("error", reject)
      }),
    ).rejects.toBeTruthy()
  })

  it("页面断开后挂起的调用以 no-page 收场", async () => {
    const { port } = await start()
    const socket = await connect(port, "", () => ({ never: true }))
    socket.removeAllListeners("message")

    const pending = post(port, { method: "snapshot" }).then((response) => response.json())
    await new Promise((resolve) => setTimeout(resolve, 30))
    socket.terminate()
    client = undefined

    const payload = (await pending) as { ok: boolean; error: { code: string } }
    expect(payload.ok).toBe(false)
    expect(payload.error.code).toBe("no-page")
  })

  it("非回环地址没有 authenticate 直接拒绝构造", () => {
    expect(() => createBridgeServer({ host: "0.0.0.0", port: 0, origins: [] })).toThrow(
      /authenticate/,
    )
  })

  it("挂到同一端口的额外路由原样转交，桥自己的路由不受影响", async () => {
    const hits: string[] = []
    const { port } = await start({
      routes: [
        {
          path: "/mcp",
          handle: (request, response) => {
            hits.push(`${request.method} ${request.url}`)
            response.writeHead(200, { "content-type": "text/plain" })
            response.end("ok")
          },
        },
      ],
    })

    const mounted = await fetch(`http://127.0.0.1:${port}/mcp`, { method: "POST" })
    expect(mounted.status).toBe(200)
    expect(await mounted.text()).toBe("ok")
    expect(hits).toEqual(["POST /mcp"])

    const status = await fetch(`http://127.0.0.1:${port}/agent/status`)
    expect(status.status).toBe(200)
  })

  it("page() 把连上的页面包成 PageGateway", async () => {
    const { server, port } = await start()
    await connect(port, "", (call) => ({ echo: call.method }))

    const page = server.page("users")
    expect(page).not.toBeNull()
    await expect(page!.snapshot()).resolves.toEqual({ echo: "snapshot" })
    expect(server.page("不存在的页面")).toBeNull()
  })

  it("status 与页面事件同步", async () => {
    const events: string[] = []
    const { port } = await start({ onPage: (event) => events.push(event.type) })
    const socket = await connect(port, "", () => ({}))
    expect(events).toEqual(["open"])
    socket.terminate()
    client = undefined
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(events).toEqual(["open", "close"])
    expect(running?.status.connected).toBe(false)
  })
})
