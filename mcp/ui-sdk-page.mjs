#!/usr/bin/env node
/**
 * ui-sdk 页面 MCP server（stdio 传输、零依赖）。
 *
 * 把页面里的 window.agent 桥（snapshot / query / act / subscribe）包装成 MCP 工具，
 * 让芝麻这类 MCP 宿主可以直接调用，而不必每轮临时写 CDP 脚本。
 *
 * 它自己不产生页面能力，只是把调用转发进浏览器：底层仍是 CDP，
 * 所以浏览器必须带 --remote-debugging-port 启动（或用后续的 DEV 桥替换 connect）。
 *
 * 环境变量：
 *   UI_SDK_CDP_PORT    调试端口，默认 9222
 *   UI_SDK_PAGE_MATCH  用来挑标签页的 URL 片段，默认 localhost:5173
 *
 * 注意：stdout 只能输出 JSON-RPC，诊断信息一律走 stderr。
 */
import { createInterface } from "node:readline"

const PORT = Number(process.env.UI_SDK_CDP_PORT ?? 9222)
const MATCH = process.env.UI_SDK_PAGE_MATCH ?? "localhost:5173"
/** 桥服务的调用地址。不设时自动探测：能连上就优先用它，省掉调试端口。 */
const DEFAULT_BRIDGE = "http://127.0.0.1:5174/agent"
const DEFAULT_BRIDGE_STATUS = "http://127.0.0.1:5174/agent/status"
let BRIDGE = process.env.UI_SDK_BRIDGE_URL ?? ""
let backendResolved = BRIDGE !== ""
const BRIDGE_TOKEN = process.env.UI_SDK_BRIDGE_TOKEN ?? ""
/** 桥接了多个页面时，按 id / URL 片段 / 标题挑一个。 */
const BRIDGE_TARGET = process.env.UI_SDK_BRIDGE_TARGET ?? ""
const PROTOCOLS = ["2024-11-05", "2025-03-26", "2025-06-18"]

/**
 * 会话开始时交给宿主的说明（MCP 的 `initialize.instructions`）。
 *
 * 这是 agent 决定怎么用这组工具之前唯一会完整读一段话的地方，
 * 所以“什么时候该开任务”放在第一条。
 */
const INSTRUCTIONS = `操作本页面的约定：
1. 一次请求里要做多件事（换页、开弹窗、填表、等人确认）时，动手之前先 page_task {op:"begin", label:"一句话说明你在做什么"}，全部做完再 {op:"end"}。label 会显示在页面角标上，人靠它知道你在忙哪件事；不包任务时，页面上的「agent 正在操作」提示会在两次 act 之间熄灭。
2. 每次 act 之前先用 page_snapshot 或 page_query 确认 ref，act 之后核对返回的 changes 再继续。
3. 带 data-agent-confirm 的步骤会停下来等人确认；被拒绝时不要重试同一步，先问人。
4. page_task 不做规划、不记录步骤进度，只标记「同一件事还在进行」；把请求拆成几步是宿主自己的 todo 的事。`

/**
 * 选后端。显式设了 UI_SDK_BRIDGE_URL 就听它的（"off" 表示只用 CDP）；
 * 没设就探一次本机桥，连上且有页面时用它，否则退回 CDP。
 */
async function pickBackend() {
  if (backendResolved) {
    return BRIDGE === "off" ? "" : BRIDGE
  }
  backendResolved = true
  try {
    const response = await fetch(DEFAULT_BRIDGE_STATUS, {
      signal: AbortSignal.timeout(600),
    })
    const status = await response.json()
    if (status.connected) {
      BRIDGE = DEFAULT_BRIDGE
      process.stderr.write(`ui-sdk-page：走桥 ${DEFAULT_BRIDGE}\n`)
      return BRIDGE
    }
    process.stderr.write("ui-sdk-page：桥在跑但没有页面连着，改用 CDP\n")
  } catch {
    process.stderr.write(`ui-sdk-page：没有桥，走 CDP :${PORT}\n`)
  }
  return ""
}

let socket
let seq = 0

async function connect() {
  if (socket && socket.readyState === WebSocket.OPEN) {
    return socket
  }
  let targets
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/json/list`)
    targets = await response.json()
  } catch {
    throw new Error(
      `端口 ${PORT} 上没有可用的调试浏览器。请用 ` +
        `--remote-debugging-port=${PORT} --user-data-dir=<专用目录> 启动 Edge/Chrome，再打开页面。`,
    )
  }
  const page = targets.find((target) => target.type === "page" && target.url.includes(MATCH))
  if (!page) {
    const pages = targets.filter((target) => target.type === "page").map((target) => target.url)
    throw new Error(`端口 ${PORT} 上没有 URL 含 "${MATCH}" 的标签页。现有页面：${pages.join("；") || "无"}`)
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true })
    ws.addEventListener("error", () => reject(new Error("CDP WebSocket 连接失败")), { once: true })
  })
  socket = ws
  ws.addEventListener("close", () => {
    socket = undefined
  })
  try {
    await sendEvaluation(ws, COLLECTOR)
  } catch (error) {
    process.stderr.write(`变更收集器安装失败：${error.message}\n`)
  }
  return ws
}

/** 连上之后求值：先确保连接与收集器就位。 */
async function evaluate(expression, awaitPromise = false) {
  const ws = await connect()
  return await sendEvaluation(ws, expression, awaitPromise)
}

/**
 * 另一种传输：POST 到桥服务（bridge/server.mjs），由它转发给页面。
 * 好处是不需要调试端口，dev 与生产都一样；代价是没有任意 JS 求值。
 */
async function bridge(method, args) {
  let response
  try {
    response = await fetch(BRIDGE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(BRIDGE_TOKEN ? { Authorization: `Bearer ${BRIDGE_TOKEN}` } : {}),
      },
      body: JSON.stringify({
        method,
        args,
        ...(BRIDGE_TARGET ? { target: BRIDGE_TARGET } : {}),
      }),
    })
  } catch (error) {
    throw new Error(`连不上桥服务 ${BRIDGE}：${error.message}。先跑 npm run bridge。`)
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(`桥服务返回 ${response.status}：${payload?.error ?? "无响应内容"}`)
  }
  if (!payload?.ok) {
    throw new Error(payload?.error ?? "桥服务返回失败")
  }
  return JSON.stringify(payload.result)
}

async function bridgeCall(name, args = {}) {
  switch (name) {
    case "page_snapshot":
      return await bridge("snapshot", {})
    case "page_query":
      return await bridge("query", args)
    case "page_act":
      return await bridge("act", { steps: args.steps })
    case "page_observe":
      return await bridge("observe", args)
    case "page_task":
      return await bridge("task", {
        op: args.op,
        ...(typeof args.label === "string" && args.label ? { label: args.label } : {}),
      })
    case "page_eval":
      throw new Error(
        "桥后端不提供任意 JS 求值（page_eval 只能用 CDP 后端）。改用 page_snapshot、page_query 或 page_act。",
      )
    default:
      throw new Error(`未知工具 ${name}`)
  }
}

/** 页面里的变更收集器：连上就装，之后任何改动都能被 page_observe 读到。 */
const COLLECTOR = `window.__uiSdkLog ? 1 : (
  window.__uiSdkLog = [],
  window.__uiSdkStop = window.agent.subscribe((change) => window.__uiSdkLog.push(change)),
  1
)`

/** 在页面上下文里求值，返回可 JSON 化的值。 */
async function sendEvaluation(ws, expression, awaitPromise = false) {
  const id = ++seq
  const reply = await new Promise((resolve, reject) => {
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id !== id) return
      ws.removeEventListener("message", onMessage)
      resolve(message)
    }
    ws.addEventListener("message", onMessage)
    ws.send(
      JSON.stringify({
        id,
        method: "Runtime.evaluate",
        params: { expression, returnByValue: true, awaitPromise, userGesture: true },
      }),
    )
  })
  if (reply.error) {
    throw new Error(reply.error.message)
  }
  const details = reply.result?.exceptionDetails
  if (details) {
    throw new Error(details.exception?.description ?? details.text ?? "页面执行出错")
  }
  return reply.result?.result?.value
}

const tools = [
  {
    name: "page_snapshot",
    description:
      "读取页面上的 ui-sdk 组件：每个组件的 ref、种类、可访问名、当前状态、可用动作。读懂页面结构的第一步。",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "page_query",
    description:
      "按条件查询组件或列表选项，不打开任何弹窗。text 匹配组件名/行文本或选项内容；within 指定一个列表；kind 限定种类；closed 为 true 时连收起的区域一起读；from 用于翻过前 50 个选项。",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        within: { type: "string" },
        kind: { type: "string" },
        closed: { type: "boolean" },
        from: { type: "integer", minimum: 0 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "page_act",
    description:
      '多步或跨页的流程（换页、开弹窗、等人确认）动手前先 page_task {op:"begin", label:"…"}，最后一步做完再 {op:"end"}，否则页面上的「agent 正在操作」提示会在两次调用之间熄灭。按顺序执行页面组件动作，如 setValue / press / focusRow / expect。ref 可以是 snapshot 里的 ref、组件的可访问名或按钮文本。返回 ok、每步结果和当前字段值；页面拒绝某一步时返回 ok:false 与 error，工具本身仍算成功。',
    inputSchema: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          items: {
            type: "object",
            properties: {
              ref: { type: "string" },
              action: { type: "string" },
              args: { type: "array", items: {} },
            },
            required: ["ref", "action"],
            additionalProperties: false,
          },
        },
      },
      required: ["steps"],
      additionalProperties: false,
    },
  },
  {
    name: "page_observe",
    description:
      "读取页面上的变更记录（谁改了什么，source 区分人还是 agent）。首次调用会装上收集器；clear 为 true 时读完清空，适合增量轮询。",
    inputSchema: {
      type: "object",
      properties: { clear: { type: "boolean" } },
      additionalProperties: false,
    },
  },
  {
    name: "page_task",
    description:
      '把一次请求里的多次 act 标成同一件事：begin 时点亮页面上的「agent 正在操作」提示并显示 label，end 时收掉；中间换页、开弹窗、等人确认、反复调 page_act 都不会熄灭。op=status 只读当前状态。它不做规划、不记步骤进度，只标记「同一件事还在进行」；规划请用宿主自己的 todo。动手前 begin、做完 end；忘了 end 会在 120 秒没有动作后自动结束。',
    inputSchema: {
      type: "object",
      properties: {
        op: {
          type: "string",
          enum: ["begin", "end", "status"],
          description: "begin 开始任务、end 结束任务、status 只读当前状态",
        },
        label: {
          type: "string",
          description:
            "begin 时给的一句人话，会显示在页面角标上，例如「添加角色并绑定用户」；end/status 时忽略",
        },
      },
      required: ["op"],
      additionalProperties: false,
    },
  },
  {
    name: "page_eval",
    description:
      "调试逃生口：在页面里执行一段 JS 表达式并返回结果。只在需要检查 window.agent 覆盖不到的东西（如 DOM 计数）时使用。",
    inputSchema: {
      type: "object",
      properties: { expression: { type: "string" } },
      required: ["expression"],
      additionalProperties: false,
    },
  },
]

async function run(name, args = {}) {
  if (await pickBackend()) {
    return await bridgeCall(name, args)
  }

  switch (name) {
    case "page_snapshot":
      return await evaluate(`JSON.stringify(window.agent.snapshot())`)

    case "page_query":
      return await evaluate(
        `window.agent.query(${JSON.stringify(args)}).then((value) => JSON.stringify(value))`,
        true,
      )

    case "page_act":
      return await evaluate(
        `window.agent.act(${JSON.stringify({ steps: args.steps })}).then((value) => JSON.stringify(value))`,
        true,
      )

    case "page_task":
      return await evaluate(
        `JSON.stringify(window.agentTask[${JSON.stringify(args.op)}](${JSON.stringify(args.label ?? "")}) ?? "ok")`,
      )

    case "page_observe": {
      await evaluate(COLLECTOR)
      const log = await evaluate(`JSON.stringify(window.__uiSdkLog)`)
      if (args.clear) {
        await evaluate(`window.__uiSdkLog.length = 0`)
      }
      return log
    }

    case "page_eval":
      return await evaluate(
        `JSON.stringify((() => { const value = (${args.expression}); return value instanceof Promise ? value.then((v) => v) : value })())`,
        true,
      )

    default:
      throw new Error(`未知工具 ${name}`)
  }
}

function reply(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

async function handle(message) {
  const { method, params } = message
  switch (method) {
    case "initialize":
      return {
        protocolVersion: PROTOCOLS.includes(params?.protocolVersion)
          ? params.protocolVersion
          : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "ui-sdk-page", version: "0.1.0" },
        instructions: INSTRUCTIONS,
      }

    case "ping":
      return {}

    case "tools/list":
      return { tools }

    case "tools/call": {
      const name = params?.name
      if (!tools.some((tool) => tool.name === name)) {
        throw new Error(`未知工具 ${name}`)
      }
      try {
        const text = await run(name, params?.arguments ?? {})
        return {
          content: [{ type: "text", text: typeof text === "string" ? text : JSON.stringify(text) }],
          isError: false,
        }
      } catch (error) {
        return { content: [{ type: "text", text: error.message }], isError: true }
      }
    }

    default:
      throw new Error(`不支持的方法 ${method}`)
  }
}

createInterface({ input: process.stdin }).on("line", async (line) => {
  const text = line.trim()
  if (!text) {
    return
  }
  let message
  try {
    message = JSON.parse(text)
  } catch {
    return
  }
  if (message.id === undefined) {
    // 通知（如 notifications/initialized）不需要回应
    return
  }
  try {
    reply({ jsonrpc: "2.0", id: message.id, result: await handle(message) })
  } catch (error) {
    reply({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: error.message } })
  }
})

process.stderr.write(
  `ui-sdk-page MCP ready（后端：${BRIDGE ? `桥 ${BRIDGE}` : `自动（CDP :${PORT}）`}，页面 "匹配 ${MATCH}"）\n`,
)
