/// <reference types="node" />
import { createInterface } from "node:readline"
import { DriverError, isDriverError } from "./errors"
import { connectRemotePage } from "./remote"
import type {
  AuditEntry,
  DriverErrorCode,
  JsonSchema,
  McpActor,
  McpAuthRequest,
  McpCallContext,
  McpServer,
  McpServerOptions,
  McpToolSpec,
  PageGateway,
  StdioServerOptions,
  WaitCondition,
  WaitOptions,
} from "./types"

/**
 * MCP 适配器：把 `PageGateway` 的六个方法原样暴露成工具。
 *
 * 这一层只做协议与编排，不产生页面能力，也不做身份 ——
 * `authenticate` / `authorize` 是接缝，填什么由宿主决定；不填就是「没有」。
 */

const PROTOCOLS = ["2024-11-05", "2025-03-26", "2025-06-18"]
const LATEST = PROTOCOLS[PROTOCOLS.length - 1] as string

/**
 * 会话开始时唯一会被模型完整读一段话的地方，所以「什么时候开任务」放第一条。
 * 这段文字和 `page_task` 的 description 是配套的：前者讲默认习惯，后者讲机制。
 */
const DEFAULT_INSTRUCTIONS = `操作本页面的约定：
1. 一次请求里要做多件事（换页、开弹窗、填表、等人确认）时，动手之前先 page_task {op:"begin", label:"一句话说明你在做什么"}，全部做完再 {op:"end"}。label 会显示在页面角标上，人靠它知道你在忙哪件事；不包任务时，页面上的「agent 正在操作」提示会在两次 act 之间熄灭。
2. 每次 act 之前先用 page_snapshot 或 page_query 确认 ref，act 之后核对返回的 changes 再继续。
3. 带 data-agent-confirm 的步骤会停下来等人确认；被拒绝时不要重试同一步，先问人。
4. 要等异步结果（弹窗出现、字段回填、列表刷新）用 page_wait，不要连续 snapshot 轮询或 sleep。
5. page_task 不做规划、不记录步骤进度，只标记「同一件事还在进行」；把请求拆成几步是宿主自己的 todo 的事。`

const OBJECT: JsonSchema = { type: "object", properties: {}, additionalProperties: false }

/** 六个默认工具。`page_wait` 与 wait 一同发布 —— 页面侧没提供就整个不可用。 */
export const DEFAULT_TOOLS: readonly McpToolSpec[] = [
  {
    name: "page_snapshot",
    description:
      "读取页面上的 ui-sdk 组件：每个组件的 ref、种类、可访问名、当前状态、可用动作。读懂页面结构的第一步。",
    inputSchema: OBJECT,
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
      '按顺序执行页面组件动作，如 setValue / press / focusRow / expect。ref 可以是 snapshot 里的 ref、组件的可访问名或按钮文本。返回 ok、每步结果、当前字段值和策略裁决。页面拒绝某一步时返回 ok:false 与 error，工具本身仍算成功。多步或跨页的流程（换页、开弹窗、等人确认）动手前先 page_task {op:"begin"}。',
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
    name: "page_wait",
    description:
      "等一个条件成立再返回，替代反复 snapshot 和 setTimeout。kind 取 appear / disappear / value / text / action / change / quiet：appear 等弹窗或元素出现，disappear 等骨架屏消失，value 等字段等于某值，text 等某段文字出现，action 等按钮从 disabled 变可用，change 等某次变更发生，quiet 等页面安静 ms 毫秒。超时抛错（不是返回 false），所以拿到 timeout 就该换策略或问人。",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["appear", "disappear", "value", "text", "action", "change", "quiet"],
        },
        ref: { type: "string" },
        section: { type: "string" },
        text: { type: "string" },
        within: { type: "string" },
        key: { type: "string" },
        equals: {},
        action: { type: "string" },
        source: { type: "string", enum: ["agent", "person", "user", "init"] },
        ms: { type: "integer", minimum: 0 },
        timeoutMs: { type: "integer", minimum: 1 },
        intervalMs: { type: "integer", minimum: 1 },
      },
      required: ["kind"],
      additionalProperties: false,
    },
  },
]

function fail(code: DriverErrorCode, message: string): DriverError {
  return new DriverError(code, message)
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function outcomeOf(error: unknown): AuditEntry["outcome"] {
  if (!isDriverError(error)) {
    return "error"
  }
  switch (error.code) {
    case "denied":
      return "denied"
    case "refused":
    case "needs-person":
      return "refused"
    case "timeout":
      return "timeout"
    default:
      return "error"
  }
}

function textOf(value: unknown): string {
  if (typeof value === "string") {
    return value
  }
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function errorText(error: unknown): string {
  if (isDriverError(error)) {
    return `${error.message}（code: ${error.code}）`
  }
  return error instanceof Error ? error.message : String(error)
}

function waitCondition(args: Record<string, unknown>): WaitCondition {
  const kind = args.kind
  switch (kind) {
    case "appear":
    case "disappear":
      if (typeof args.ref !== "string") {
        throw fail("invalid", `${kind} 需要 ref。`)
      }
      return kind === "appear"
        ? { kind, ref: args.ref, ...(typeof args.section === "string" ? { section: args.section } : {}) }
        : { kind, ref: args.ref }
    case "value":
      if (typeof args.ref !== "string") {
        throw fail("invalid", "value 需要 ref。")
      }
      return {
        kind,
        ref: args.ref,
        ...(typeof args.key === "string" ? { key: args.key } : {}),
        equals: args.equals,
      }
    case "text":
      if (typeof args.text !== "string") {
        throw fail("invalid", "text 需要 text。")
      }
      return {
        kind,
        text: args.text,
        ...(typeof args.within === "string" ? { within: args.within } : {}),
      }
    case "action":
      if (typeof args.ref !== "string" || typeof args.action !== "string") {
        throw fail("invalid", "action 需要 ref 和 action。")
      }
      return { kind, ref: args.ref, action: args.action }
    case "change":
      return {
        kind,
        ...(typeof args.ref === "string" ? { ref: args.ref } : {}),
        ...(typeof args.key === "string" ? { key: args.key } : {}),
        ...(typeof args.source === "string" ? { source: args.source as never } : {}),
      }
    case "quiet":
      return { kind, ms: typeof args.ms === "number" ? args.ms : 300 }
    default:
      throw fail("invalid", `未知的等待条件 ${String(kind)}。`)
  }
}

function waitOptions(args: Record<string, unknown>): WaitOptions {
  return {
    ...(typeof args.timeoutMs === "number" ? { timeoutMs: args.timeoutMs } : {}),
    ...(typeof args.intervalMs === "number" ? { intervalMs: args.intervalMs } : {}),
  }
}

/** 默认实现：工具名直接映射到 gateway。`handle` 传入即整体替换，不合并。 */
async function runDefault(
  tool: string,
  args: Record<string, unknown>,
  context: McpCallContext,
): Promise<unknown> {
  const page = context.page
  switch (tool) {
    case "page_snapshot":
      return await page.snapshot()
    case "page_query":
      return await page.query(args as never)
    case "page_act": {
      if (!Array.isArray(args.steps)) {
        throw fail("invalid", "page_act 需要 steps 数组。")
      }
      return await page.act({ steps: args.steps } as never, { source: "mcp" })
    }
    case "page_observe":
      return await page.observe({ clear: args.clear === true })
    case "page_task": {
      const op = args.op
      if (op !== "begin" && op !== "end" && op !== "status") {
        throw fail("invalid", "page_task 的 op 只能是 begin / end / status。")
      }
      return await page.task(op, typeof args.label === "string" ? args.label : undefined)
    }
    case "page_wait":
      return await page.wait(waitCondition(args), waitOptions(args))
    default:
      throw fail("invalid", `未知工具 ${tool}。`)
  }
}

export function createMcpServer(options: McpServerOptions): McpServer {
  const tools = [...(options.tools ?? DEFAULT_TOOLS)]
  const byName = new Map(tools.map((tool) => [tool.name, tool]))
  const instructions = options.instructions ?? DEFAULT_INSTRUCTIONS
  const name = options.name ?? "ui-sdk-page"
  const version = options.version ?? "0.1.0"

  async function authorize(
    actor: McpActor | null,
    tool: string,
    args: Record<string, unknown>,
  ): Promise<void> {
    if (!options.authorize) {
      return
    }
    if (!(await options.authorize(actor, tool, args))) {
      throw fail("denied", `当前身份不能调用 ${tool}。`)
    }
  }

  async function call(
    tool: McpToolSpec,
    args: Record<string, unknown>,
    request: McpAuthRequest,
  ): Promise<unknown> {
    const started = Date.now()
    let actor: McpActor | null = null
    let page: PageGateway | null = null
    let outcome: AuditEntry["outcome"] = "ok"
    let error: { code: DriverErrorCode; message: string } | undefined

    try {
      if (options.authenticate) {
        actor = await options.authenticate(request)
        if (!actor) {
          throw fail("denied", "未通过身份校验。")
        }
      }
      if (!page) {
        page = await options.resolvePage(request)
      }
      if (!page) {
        throw fail("no-page", "没有可用的页面：确认页面已打开并连上桥。")
      }
      await authorize(actor, tool.name, args)

      const context: McpCallContext = {
        actor,
        page,
        tool: tool.name,
        signal: new AbortController().signal,
      }
      const result = tool.handle
        ? await tool.handle(args, context)
        : await runDefault(tool.name, args, context)
      return {
        content: [{ type: "text", text: textOf(result) }],
        isError: false,
      }
    } catch (caught) {
      outcome = outcomeOf(caught)
      error = {
        code: isDriverError(caught) ? caught.code : "invalid",
        message: caught instanceof Error ? caught.message : String(caught),
      }
      return {
        content: [{ type: "text", text: errorText(caught) }],
        isError: true,
      }
    } finally {
      await options.audit?.({
        at: started,
        durationMs: Date.now() - started,
        actor,
        tool: tool.name,
        outcome,
        ...(error ? { error } : {}),
      })
    }
  }

  async function handle(message: unknown, request?: McpAuthRequest): Promise<unknown> {
    const rpc = asRecord(message)
    const id = rpc.id as string | number | null | undefined
    const method = typeof rpc.method === "string" ? rpc.method : ""
    const params = asRecord(rpc.params)
    const auth: McpAuthRequest = request ?? { transport: "stdio" }

    /** 通知没有 id，不需要响应。 */
    const reply = (result: unknown) => (id === undefined ? null : { jsonrpc: "2.0", id, result })
    const reject = (code: number, message: string, data?: unknown) =>
      id === undefined
        ? null
        : { jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } }

    switch (method) {
      case "initialize": {
        const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : ""
        return reply({
          protocolVersion: PROTOCOLS.includes(asked) ? asked : LATEST,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name, version },
          instructions,
        })
      }

      case "ping":
        return reply({})

      case "tools/list":
        return reply({
          tools: tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
          })),
        })

      case "tools/call": {
        const toolName = typeof params.name === "string" ? params.name : ""
        const tool = byName.get(toolName)
        if (!tool) {
          return reject(-32602, `未知工具 ${toolName || "(缺少 name)"}。`)
        }
        const args = asRecord(params.arguments)
        try {
          return reply(await call(tool, args, auth))
        } catch (caught) {
          // call() 已把工具失败收成 isError；能到这里说明是认证阶段的硬错误。
          return reject(-32001, errorText(caught), isDriverError(caught) ? { code: caught.code } : undefined)
        }
      }

      case "resources/list":
        return reply({ resources: [] })

      case "prompts/list":
        return reply({ prompts: [] })

      default:
        return reject(-32601, `不支持的方法 ${method || "(缺少 method)"}。`)
    }
  }

  return {
    handle,
    get tools() {
      return tools
    },
    async close() {
      /* 服务端本身不持有连接；页面侧由调用方的 gateway 负责关闭。 */
    },
  }
}

/** stdio 入口的句柄：`close()` 停掉读循环，不退出进程。 */
export interface StdioHandle {
  readonly server: McpServer
  close(): Promise<void>
}

/**
 * 参考档：stdio + 回环桥，零额外依赖。
 *
 * 凭据来自环境（`UI_SDK_BRIDGE_TOKEN`），桥端会逐次校验；这一层不假装有账号体系。
 * stdout 只写 JSON-RPC，诊断一律走 stderr。
 */
export function runStdioServer(options: StdioServerOptions = {}): StdioHandle {
  const bridgeUrl =
    options.bridgeUrl ?? process.env.UI_SDK_BRIDGE_URL ?? "http://127.0.0.1:5174/agent"
  const token = options.token ?? process.env.UI_SDK_BRIDGE_TOKEN ?? ""
  const target = process.env.UI_SDK_BRIDGE_TARGET ?? ""
  const timeoutMs = options.timeoutMs ?? 320_000

  let page: PageGateway | null = null
  const open = () => {
    page ??= connectRemotePage({
      url: bridgeUrl,
      ...(token ? { token } : {}),
      ...(target ? { target } : {}),
      timeoutMs,
    })
    return page
  }

  const server = createMcpServer({
    ...options,
    resolvePage: options.resolvePage ?? (() => open()),
  })

  const rl = createInterface({ input: process.stdin })
  const pending = new Set<Promise<void>>()

  const write = (message: unknown) => {
    if (message === null) {
      return
    }
    process.stdout.write(`${JSON.stringify(message)}\n`)
  }

  const auth: McpAuthRequest = { transport: "stdio", ...(token ? { token } : {}) }

  rl.on("line", (line) => {
    const text = line.trim()
    if (!text) {
      return
    }
    let message: unknown
    try {
      message = JSON.parse(text)
    } catch {
      return
    }
    const job = (async () => {
      try {
        write(await server.handle(message, auth))
      } catch (error) {
        const id = asRecord(message).id
        if (id !== undefined) {
          write({
            jsonrpc: "2.0",
            id,
            error: { code: -32603, message: error instanceof Error ? error.message : String(error) },
          })
        }
      }
    })()
    pending.add(job)
    void job.finally(() => pending.delete(job))
  })

  process.stderr.write(
    `ui-sdk-page MCP ready（桥 ${bridgeUrl}${target ? `，目标 ${target}` : ""}）\n`,
  )

  return {
    server,
    async close() {
      rl.close()
      await Promise.allSettled([...pending])
      page?.close?.()
    },
  }
}
