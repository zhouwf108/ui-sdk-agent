/**
 * ui-sdk-agent-driver · 接口草案
 *
 * 只有类型与签名，没有一行实现。目的不是「能跑」，而是把边界摆到台面上：
 * 哪些概念属于本包、哪些属于宿主、哪些属于 `@ui-sdk/core`。
 *
 * 三条硬约束在类型层面就是可见的：
 *   1. 没有任何 UI 框架类型（没有 Vue/React 的 import，也没有组件 props）。
 *   2. `confirm` 是回调而不是组件 —— 渲染归宿主，包只负责「问、等、收尾」。
 *   3. 身份只在 `/mcp` 与 `/bridge` 的钩子上出现，且是可选的；不给就等于没有。
 *
 * 校验方式（本文件刻意不参与项目构建）：
 *   npx tsc --noEmit --strict --target ES2022 --module ESNext \
 *     --moduleResolution Bundler --skipLibCheck --ignoreConfig docs/agent-driver/types.ts
 *
 *   `--ignoreConfig` 是 TS 6 的要求：命令行给了文件就不再读 tsconfig，
 *   不加会直接报 TS5112。
 *
 * ⚠️ 本文件不可被 import 或打包：所有导出都是 `declare`，运行时是空的。
 *    实现落地时把 `declare` 换成函数体，文件挪进 `src/`。
 */
import type {
  AgentAction,
  AgentComponent,
  AgentStep,
  ObservedChange,
  createAgent,
} from "@ui-sdk/core/agent"
import type { DriverError } from "./errors"

// ─────────────────────────────────────────────────────────────
// 0. 从 core 派生，而不是抄一遍
//
// core 的 act/query 返回值是内联对象类型，没有导出名字。抄一遍迟早会漂移，
// 所以这里用 ReturnType/Parameters 直接对齐；core 升版时它会自己跟着变。
// ─────────────────────────────────────────────────────────────

type CoreAgent = ReturnType<typeof createAgent>

/** `snapshot()` 的结果：页面上每个组件一条。 */
export type SnapshotResult = ReturnType<CoreAgent["snapshot"]>
/** `query()` 的入参。 */
export type QueryInput = Parameters<CoreAgent["query"]>[0]
/** `query()` 的结果：组件列表，或 `{ error }`。 */
export type QueryResult = Awaited<ReturnType<CoreAgent["query"]>>
/** `act()` 的入参：一串步骤。 */
export type ActInput = Parameters<CoreAgent["act"]>[0]
/** core 的 `act()` 原始返回，本包在此基础上加 driver 字段。 */
export type CoreActResult = Awaited<ReturnType<CoreAgent["act"]>>
/** 交给 WebMCP / 模型 API 的 JSON Schema（core 的 `agentTools` 元素）。 */
export type ToolSpec = CoreAgent["tools"][number]
/** 变更来自谁：`"agent"` 之外都是人。 */
export type ChangeOrigin = ObservedChange["source"]

export type { AgentAction, AgentComponent, AgentStep, ObservedChange }

// ─────────────────────────────────────────────────────────────
// 1. 错误：agent 要能据此决策，而不是读一段字符串
// ─────────────────────────────────────────────────────────────

/**
 * - `timeout`     等待超时（wait 到期，或单步超过 confirmTimeout）
 * - `needs-person` 这一步要人点头，但页面上没人（presence 为假）
 * - `refused`     有人在场并明确拒绝了这一步
 * - `denied`      策略直接拒绝，没有进入确认流程
 * - `no-page`     连接侧找不到目标页面（桥/MCP 专用）
 * - `invalid`     入参形状不对，或该传输不支持这个方法
 * - `disposed`    driver 已 dispose，后续调用一律失败
 */
export type DriverErrorCode =
  | "timeout"
  | "needs-person"
  | "refused"
  | "denied"
  | "no-page"
  | "invalid"
  | "disposed"

/**
 * 错误类是 [`./errors`](./errors.ts) 里的 `DriverError`：带 `code`、`step`、`detail`，
 * 过桥或过 MCP 时按同一形状序列化。这里只留错误码。
 */

// ─────────────────────────────────────────────────────────────
// 2. 策略：谁能做什么
// ─────────────────────────────────────────────────────────────

/** 调用来自哪条通道。策略通常按它分流：本人操作放行，外部调用要确认。 */
export type DriverSource = "embedded" | "bridge" | "mcp" | "custom"

export type PolicyVerdict = "allow" | "confirm" | "deny"

/** 允许带一句理由；纯字符串是其简写。理由会进 `StepDecision.reason` 与审计。 */
export type PolicyDecision = PolicyVerdict | { verdict: PolicyVerdict; reason?: string }

export interface PolicyContext {
  source: DriverSource
  /** 该步所属的任务；没有包任务时为 null。 */
  task: TaskInfo | null
  /** 页面侧现在能不能找到人回答确认（presence 的当前值）。 */
  present: boolean
  /** 页面自己标了 `data-agent-confirm`，即这一步按设计就该由人决定。 */
  marked: boolean
}

export type PolicyClassify = (
  step: AgentAction,
  context: PolicyContext,
) => PolicyDecision | Promise<PolicyDecision>

export interface Policy {
  classify: PolicyClassify
}

/**
 * core 的 `allow`，原样保留为逃生口。它在本包的策略之后执行，两者都通过才放行；
 * 返回 false 视为 `denied`，不再询问人。
 */
export type AllowHook = (
  step: AgentAction,
  context: { signal: AbortSignal; source: DriverSource },
) => boolean | Promise<boolean>

// ─────────────────────────────────────────────────────────────
// 3. 人：确认与在场
// ─────────────────────────────────────────────────────────────

export interface ConfirmRequest {
  /** 同一次询问内唯一，宿主可用它做去重 / 埋点。 */
  id: string
  /** 一句话说清 agent 要改什么：来自 `data-agent-confirm`，或策略自己写的理由。 */
  sentence: string
  component: string
  label?: string
  action: string
  args: readonly unknown[]
  source: DriverSource
  /** 属于哪个任务；确认框可以据此显示「添加角色并绑定用户 · 2/3」。 */
  task: TaskInfo | null
  /** 调用方取消、或超过 confirmTimeout 时 abort。宿主应据此关掉自己的框。 */
  signal: AbortSignal
}

/**
 * 宿主渲染确认 UI 的唯一入口。
 *
 * 约定期限内必须 resolve：driver 会用自己的计时器兜底（abort + 判为 `refused`），
 * 但不要依赖它 —— 那意味着人多等了一整段超时。
 */
export type ConfirmHandler = (request: ConfirmRequest) => Promise<boolean>

/**
 * 「现在有没有人能回答」。同步或异步都行。
 *
 * 返回 false 时，需要确认的步骤立刻以 `needs-person` 失败，**不弹任何东西**，
 * 也不占满 5 分钟。这是无人值守场景（定时任务、后台 agent）最需要的一条。
 */
export type PresenceProbe = () => boolean | Promise<boolean>

/**
 * 「现在这几步是本人发的」的计数器。
 *
 * 面板里的命令是本人敲的，再弹一次确认属于重复询问；而 MCP、桥、浏览器内置 agent
 * 都是无人值守的调用方，必须过确认。用计数而不是布尔：act 期间可能有别的调用方
 * 嵌套，恢复时不能把别人的状态抹掉。
 *
 * 典型用法：`policy` 里 `step.confirm && !human.active ? "confirm" : "allow"`，
 * 面板执行时 `human.run(() => agent.act(...))`。
 */
export interface HumanScope {
  /** 当前是否有人在操作。 */
  readonly active: boolean
  /** 在「人正在操作」的上下文里执行；同步抛错与 Promise 拒绝都会正确归零。 */
  run<T>(body: () => Promise<T>): Promise<T>
}

/**
 * 每一步放行之前的观察点：日志、埋点、外部提示。
 *
 * 只读，抛出的异常会被吞掉——观察者不该改变这一步的裁决。
 */
export type StepObserver = (
  step: AgentAction,
  context: { source: DriverSource; taskId?: string; index: number },
) => void

// ─────────────────────────────────────────────────────────────
// 4. 作用域：run 与 task
// ─────────────────────────────────────────────────────────────

/**
 * 一次 `act()` 就是一轮 run —— 明确的开始与结束，不靠「看起来没动静了」去猜。
 * task 是外层：一次用户请求可以包住好几轮 run，中间还能换页、开弹窗、等人。
 */
export interface RunInfo {
  id: string
  taskId?: string
  /** 本轮计划的步数；0 表示调用方没给。 */
  steps: number
  /** 已经放行的步数。 */
  step: number
  ageMs: number
}

export interface TaskInfo {
  id: string
  label: string
  ageMs: number
  /** 这个任务里已经完成的 act 次数。 */
  acts: number
}

/** 任务内部的便捷句柄：把 act 自动挂到当前任务上。 */
export interface TaskScope {
  readonly id: string
  readonly label: string
  act(input: ActInput, options?: ActOptions): Promise<ActOutcome>
  /** 「轮到人了」：视觉层换色，但任务不结束、不缩短寿命。 */
  attention(reason?: string): void
}

export interface TaskControl {
  /** 命令式开始；供无法使用 `run` 的调用方（MCP 的多次独立调用）使用。 */
  begin(label?: string): TaskInfo
  /** 结束最内层任务；没开就抛 `invalid`，不静默忽略。 */
  end(): TaskInfo
  status(): { open: boolean; label: string; depth: number; ageMs: number }
  /** 作用域形式：即使 body 抛错也保证收尾。 */
  run<T>(label: string, body: (scope: TaskScope) => Promise<T>): Promise<T>
}

// ─────────────────────────────────────────────────────────────
// 5. 执行：act 的返回，以及每一步是怎么被放行的
// ─────────────────────────────────────────────────────────────

export interface StepDecision {
  /** 从 0 开始，与 `CoreActResult.steps` 对齐。 */
  step: number
  ref: string
  component: string
  action: string
  verdict: PolicyVerdict
  reason?: string
  /** 最终由谁放行：策略直放，还是人点了允许。 */
  by: "policy" | "person"
  durationMs: number
}

export type ActOutcome = CoreActResult & {
  runId: string
  /** 落在哪个任务里；没包任务时为 undefined。 */
  taskId?: string
  /** 与 `steps` 等长（中途被拒则更短）。 */
  decisions: StepDecision[]
  /** 给调用方的一句人话，例如「这次调用没有包任务，页面提示已在两次调用之间熄灭」。 */
  hint?: string
}

export interface ActOptions {
  signal?: AbortSignal
  /** 指定任务 id；缺省挂到最内层开着的任务。 */
  task?: string
  /** 覆盖本次调用的单步确认上限。 */
  confirmTimeout?: number
  /** 这次调用来自哪条通道；策略通常按它分流。缺省 `"embedded"`。 */
  source?: DriverSource
}

/**
 * 驱动页面的 agent 面。`snapshot` / `query` / `act` / `subscribe` 与 core 同名同义，
 * 区别只在 `act` 会走策略、确认、作用域，并回报 `decisions`。
 */
export interface DriverAgent {
  snapshot(): SnapshotResult
  query(input: QueryInput): Promise<QueryResult>
  act(input: ActInput, options?: ActOptions): Promise<ActOutcome>
  subscribe(listener: (change: ObservedChange) => void): () => void
  /** 原样的三件 JSON Schema，可直接交给 WebMCP 或模型 API。 */
  readonly tools: readonly ToolSpec[]
}

/**
 * 跨进程的异步面。
 *
 * 为什么需要它：页面里的 `snapshot()` 是同步的（core 直接读内存），而 HTTP / stdio
 * 那头不可能同步拿到结果。MCP 与桥的调用方都只用这个接口，页面侧用
 * `localGateway(driver)` 适配，进程外用 `connectRemotePage(options)`。
 */
export interface PageGateway {
  snapshot(): Promise<SnapshotResult>
  query(input: QueryInput): Promise<QueryResult>
  act(input: ActInput, options?: ActOptions): Promise<ActOutcome>
  /** 读变更记录；`clear` 为 true 时读完清空。 */
  observe(options?: { clear?: boolean }): Promise<ObservedChange[]>
  wait(condition: WaitCondition, options?: WaitOptions): Promise<WaitResult>
  task(
    op: "begin" | "end" | "status",
    label?: string,
  ): Promise<{ open: boolean; label: string; depth: number; ageMs: number }>
  state(): DriverState
  close?(): void
}

// ─────────────────────────────────────────────────────────────
// 6. 等待：把「轮询 snapshot」换成一句条件
// ─────────────────────────────────────────────────────────────

/**
 * 每一类都对应一个 agent 反复写过的循环：
 * - `appear` / `disappear`  等弹窗、等骨架屏消失
 * - `value`                 等异步校验、等表单回填
 * - `text`                  等 toast / 空状态出现
 * - `action`                等按钮从 disabled 变成可用
 * - `change`                等某次变更发生（人改的、agent 改的都可筛）
 * - `quiet`                 「别急，等它稳一下」——替代 setTimeout 睡觉
 */
export type WaitCondition =
  | { kind: "appear"; ref: string; section?: string }
  | { kind: "disappear"; ref: string }
  | { kind: "value"; ref: string; key?: string; equals: unknown }
  | { kind: "text"; text: string; within?: string }
  | { kind: "action"; ref: string; action: string }
  | { kind: "change"; ref?: string; key?: string; source?: ChangeOrigin }
  | { kind: "quiet"; ms: number }

export interface WaitOptions {
  /** 默认 5000。到点抛 `timeout`，不是返回 false —— 让 agent 必须处理。 */
  timeoutMs?: number
  signal?: AbortSignal
  /** 非事件驱动的条件（value/text/action）多久看一次，默认 100。 */
  intervalMs?: number
}

export interface WaitResult {
  condition: WaitCondition
  elapsedMs: number
  /** 命中的组件；`quiet` 与 `change` 可能为 null。 */
  matched: AgentComponent | null
  state: DriverState
}

// ─────────────────────────────────────────────────────────────
// 7. 状态流：给「人看得见的提示」用的最小面
// ─────────────────────────────────────────────────────────────

export type DriverPhase = "idle" | "busy" | "waiting" | "disposed"

/**
 * 一份快照，够画一圈边框和一个角标，也够让宿主判断「现在该不该弹东西」。
 * 刻意不含日志、不含历史：订阅者要的是当前态，不是流水。
 */
export interface DriverState {
  phase: DriverPhase
  /** 最内层开着的任务。 */
  task: TaskInfo | null
  /** 嵌套层数；>1 时说明调用方套了两层 begin。 */
  depth: number
  /** 正在跑的 act。 */
  run: RunInfo | null
  /** 正在等人回答的那一个问题。 */
  waiting: ConfirmRequest | null
  /** 每次变化 +1；订阅者据此跳过重复渲染。 */
  revision: number
}

export type StateListener = (state: DriverState) => void

/** 能订阅状态的最小面：页面内的 driver 与测试替身都满足。 */
export interface StateSource {
  subscribe(listener: StateListener): () => void
}

// ─────────────────────────────────────────────────────────────
// 8. driver 本体
// ─────────────────────────────────────────────────────────────

/**
 * 任何适配器都能依赖的面：请求/响应 + 当前状态。
 *
 * 跨进程（桥、MCP over HTTP）只能拿到这个，因为 `subscribe` 需要长连接；
 * 页面内的 `LocalDriver` 才是全量。
 */
export interface Driver {
  readonly agent: DriverAgent
  readonly task: TaskControl
  /** 当前状态；跨进程实现里是最后一次已知值。 */
  readonly state: DriverState
  wait(condition: WaitCondition, options?: WaitOptions): Promise<WaitResult>
  dispose(): void
}

export interface LocalDriver extends Driver {
  subscribe(listener: StateListener): () => void
}

export interface DriverOptions {
  /** 出现在状态与审计里的名字，默认 "page"。 */
  name?: string
  /**
   * 绑哪个 document。默认 `globalThis.document`。
   * 显式传入是为了一次进程里跑多个页面（iframe / 测试）。
   */
  document?: Document
  policy?: Policy | PolicyClassify
  allow?: AllowHook
  confirm?: ConfirmHandler
  presence?: PresenceProbe
  /**
   * 每一步之前的回调（日志、埋点、外部 UI）。先于策略与高亮执行，
   * 抛错只会被吞掉，不改变这一步的裁决。
   */
  onStep?: StepObserver
  /** 状态变化时回调；等价于 subscribe，但省一次手动登记。 */
  notify?: StateListener
  /** 失败的统一出口。抛出异常不会中断调用方，只用于上报。 */
  onError?: (error: DriverError) => void
  /** 单步等 allow 的上限，透传给 core，默认 5 分钟。 */
  timeoutMs?: number
  /** 等宿主确认的上限，默认与 `timeoutMs` 相同。 */
  confirmTimeoutMs?: number
}

/** 工厂实现见 [`./driver`](./driver.ts)：`createDriver(options)`。 */

// ─────────────────────────────────────────────────────────────
// 9. 桥：页面侧客户端 + Node 侧服务端
//
// 帧格式是公开契约，宿主可以自己实现传输（比如换成 postMessage 或 IPC）。
// ─────────────────────────────────────────────────────────────

export type BridgeMethod =
  | "snapshot"
  | "query"
  | "act"
  | "observe"
  | "task"
  | "wait"
  | "state"

/** 调用方 → 页面。`id` 由调用方生成，原样带回。 */
export interface BridgeCall {
  id: number | string
  method: BridgeMethod
  args?: unknown
}

/**
 * 页面 → 调用方。失败时带结构化 `error`，不再是一句字符串 ——
 * agent 需要区分「超时」和「被拒绝」，否则只能重试。
 */
export type BridgeReply =
  | { id: number | string; ok: true; result: unknown }
  | {
      id: number | string
      ok: false
      error: { code: DriverErrorCode; message: string; detail?: unknown }
    }

/** 页面主动推的帧：连上时的自我介绍，以及状态变化。 */
export type PageFrame =
  | { type: "ready"; pageId?: string; url: string; title: string }
  | { type: "state"; state: DriverState }

export type ServerFrame = BridgeCall

export interface BridgeClientOptions {
  /** 由调用方传入，例如 `ws://127.0.0.1:5174/__agent`。 */
  url: string
  /** 服务端要求时带在查询串上。 */
  token?: string
  /** 断开后重连间隔；0 表示不重连。 */
  retryMs?: number
  /**
   * 上报当前地址与标题。SPA 换路由不会重连，换页后要再报一次，
   * 否则服务端按 URL 挑页面会挑错。
   */
  announce?: () => { url: string; title: string } | null
  /** 只允许这些方法；缺省全部。生产上把 `act` 之外的都关掉也很常见。 */
  methods?: readonly BridgeMethod[]
}

export interface BridgeClient {
  readonly connected: boolean
  /** 路由变化后调用一次。 */
  announce(): void
  dispose(): void
}

/** 页面侧实现见 [`./bridge`](./bridge.ts)：`attachBridge(page, options)`。 */

export interface BridgeRequestAuth {
  origin?: string
  token?: string
  address?: string
}

export interface BridgePageInfo {
  id: string
  url: string
  title: string
  connectedAt: number
  /** 页面推上来的最后一份状态；未推过则为 undefined。 */
  state?: DriverState
}

/**
 * 挂在桥的 HTTP server 上的额外路由，和 `/agent` 共用同一个端口。
 *
 * 典型用法是把 MCP 的 `handle` 挂到 `/mcp`：客户端只记一个地址，进程也只起一个。
 * 请求与响应只声明桥真正用到的成员，免得把 `node:http` 的类型拖进浏览器侧的入口。
 */
export interface BridgeHttpRequest {
  method?: string
  url?: string
  headers: Record<string, string | string[] | undefined>
}

export interface BridgeHttpResponse {
  writeHead(status: number, headers?: Record<string, string>): unknown
  end(chunk?: unknown): unknown
  readonly writableEnded?: boolean
}

export interface BridgeRoute {
  /** 精确匹配的路径，例如 `/mcp`。 */
  path: string
  /** 命中即整条交给它：写状态码、写响应都归它，桥不再插手。 */
  handle(request: BridgeHttpRequest, response: BridgeHttpResponse): void | Promise<void>
}

export interface BridgeServerOptions {
  /**
   * 监听地址。**必填**：包不猜部署环境，由调用方（薄壳 / 宿主）传入，
   * 想读环境变量或默认 `127.0.0.1` 都放在那一层。
   */
  host: string
  /** 监听端口。**必填**；传 0 表示让系统挑一个空闲端口。 */
  port: number
  /** WebSocket 路径，默认 `/__agent`（包内的协议约定，不是部署地址）。 */
  path?: string
  /**
   * 允许的页面来源。**必填**：空数组表示不校验（仅回环时合理），
   * 所以「放行哪些站点」必须由调用方明确表态，不由包替你决定。
   */
  origins: readonly string[]
  token?: string
  /** 单次调用超时，必须大于确认上限。 */
  timeoutMs?: number
  /**
   * 非回环地址**必须**提供，否则构造时直接抛错（fail closed）。
   * 不要在文档里写「建议配置」然后默认放行。
   */
  authenticate?: (request: BridgeRequestAuth) => boolean | Promise<boolean>
  onPage?: (event: { type: "open" | "close"; page: BridgePageInfo }) => void
  /**
   * 额外的 HTTP 路由，与 `/agent` 同一个 server、同一个端口。
   * 只按精确路径匹配，命中后完全由 `handle` 负责；桥不做鉴权、不设 CORS。
   */
  routes?: readonly BridgeRoute[]
}

export interface BridgeServer {
  readonly status: {
    connected: boolean
    pages: readonly BridgePageInfo[]
    token: "required" | "off"
    origins: readonly string[]
  }
  /**
   * 按 id / URL 片段 / 标题取一个页面，包成 `PageGateway`；找不到返回 null。
   * 给挂在同一个进程里的调用方用（例如 MCP 路由），省掉一跳 HTTP。
   */
  page(target?: string): PageGateway | null
  listen(): Promise<{ host: string; port: number }>
  close(): Promise<void>
}

/** 服务端实现见 [`./bridge-server`](./bridge-server.ts)：`createBridgeServer(options)`。 */

/** 跨进程的页面：方法映射到 `BridgeCall`，`state` 是最后一次已知值。 */
export interface RemotePageOptions {
  url: string
  token?: string
  /** 多个页面时按 id / URL 片段 / 标题挑。 */
  target?: string
  timeoutMs?: number
}

/** 跨进程实现见 [`./remote`](./remote.ts)：`connectRemotePage(options)`。 */

// ─────────────────────────────────────────────────────────────
// 10. MCP：只做机制，身份留接缝
//
// 规范里 authorization 是 optional，且只对 HTTP 定义 OAuth 2.1；stdio 明确不走，
// 凭据来自环境。所以这里没有「登录」，只有「验证宿主给的 actor」。
// ─────────────────────────────────────────────────────────────

export type McpTransport = "stdio" | "http"

export interface McpAuthRequest {
  transport: McpTransport
  token?: string
  headers?: Readonly<Record<string, string>>
  sessionId?: string
}

export interface McpActor {
  id: string
  name?: string
  /** 自由字段；怎么映射到权限由宿主的 `authorize` 决定。 */
  roles?: readonly string[]
  scopes?: readonly string[]
}

export interface McpCallContext {
  actor: McpActor | null
  page: PageGateway
  tool: string
  signal: AbortSignal
}

/** 默认工具名。`page_wait` 与 wait 一同发布；不开 wait 时不出现在 tools/list。 */
export type DefaultToolName =
  | "page_snapshot"
  | "page_query"
  | "page_act"
  | "page_observe"
  | "page_task"
  | "page_wait"

/** 工具入参的 JSON Schema。刻意不绑 core 的那份联合类型：MCP 工具可以自定义。 */
export interface JsonSchema {
  type: string
  properties?: Record<string, unknown>
  required?: readonly string[]
  additionalProperties?: boolean
}

export interface McpToolSpec {
  name: string
  description: string
  inputSchema: JsonSchema
  /** 覆盖默认实现；默认实现把工具名映射到 agent / task / wait。 */
  handle?: (args: Record<string, unknown>, context: McpCallContext) => Promise<unknown>
}

export interface AuditEntry {
  at: number
  durationMs: number
  actor: McpActor | null
  tool?: string
  step?: AgentStep
  verdict?: PolicyVerdict
  outcome: "ok" | "denied" | "refused" | "timeout" | "error"
  error?: { code: DriverErrorCode; message: string }
}

export interface McpServerOptions {
  /** 一次会话对应哪个页面。找不到返回 null，工具调用回 `no-page`。 */
  resolvePage(request: McpAuthRequest): PageGateway | null | Promise<PageGateway | null>
  /** 返回 null 表示未认证；未配置时不校验（仅 stdio / 回环合理）。 */
  authenticate?(request: McpAuthRequest): McpActor | null | Promise<McpActor | null>
  /** 工具级授权。默认全部放行 —— 默认档的边界靠传输，不靠这里假装有权限系统。 */
  authorize?(
    actor: McpActor | null,
    tool: string,
    args: Record<string, unknown>,
  ): boolean | Promise<boolean>
  audit?(entry: AuditEntry): void | Promise<void>
  /** 增删改工具面。传入即整体替换默认集合，不做合并 —— 少一层隐式行为。 */
  tools?: readonly McpToolSpec[]
  /** 覆写 `initialize` 返回给模型的会话说明。默认内容把「什么时候开任务」放第一条。 */
  instructions?: string
  name?: string
  version?: string
}

export interface McpServer {
  /**
   * 收一条 JSON-RPC 消息，返回一条响应；传输不在本层。
   *
   * `request` 描述这条消息从哪来（stdio / http、token、headers、sessionId），
   * 交给 `resolvePage` 与 `authenticate`。通知（没有 id）返回 null。
   */
  handle(message: unknown, request?: McpAuthRequest): Promise<unknown>
  readonly tools: readonly McpToolSpec[]
  close(): Promise<void>
}

/** 服务端实现见 [`./mcp`](./mcp.ts)：`createMcpServer(options)`。 */

/**
 * 本地参考档：stdio + 回环桥 + 可选 token。
 *
 * 它走的是同一套 hook（`authenticate` 缺省为「token 相等」），不是旁路；
 * 想接自家身份就换成 `createMcpServer`。
 */
export interface StdioServerOptions extends Partial<McpServerOptions> {
  token?: string
  /**
   * 桥的调用地址。**必填**：包不写默认 IP / 端口，也不读环境变量——
   * `UI_SDK_BRIDGE_URL` 之类的约定属于启动它的薄壳。
   */
  bridgeUrl: string
  /** 多个页面时按 id / URL 片段 / 标题挑一个。 */
  target?: string
  timeoutMs?: number
}

/** 参考 stdio 入口见 [`./mcp`](./mcp.ts)：`runStdioServer(options)`。 */

// ─────────────────────────────────────────────────────────────
// 11. 视觉层（v0.1 包含）
//
// 纯 DOM + CSS 变量，不认识 Vue/React。核心难点不在画，而在「不被弹层遮罩盖住」：
// 监听 `toggle` 把自己重新入 top layer，等待确认时换色而不是熄灭。
//
// 默认开启，但要能整层关掉（生产、嵌入到别人的页面、只想用状态流自己画），
// 所以开关、颜色、文案、时长都是选项，`update()` 支持运行时热改。
// ─────────────────────────────────────────────────────────────

/** 角标文案。任务有 label 时用模板里的 `{label}` 占位。 */
export interface AffordanceBadgeText {
  /** 一轮操作进行中，默认「agent 正在操作此页面」。 */
  busy?: string
  /** 等人确认，默认「等待你确认」。 */
  waiting?: string
  /** 有任务 label，默认「agent：{label}」。 */
  task?: string
  /** 有任务 label 且在等人，默认「等待你确认：{label}」。 */
  taskWaiting?: string
}

export interface AffordancesOptions {
  document?: Document
  /** 默认 true。false 时 `mount()` 是空操作，不创建任何节点。 */
  enabled?: boolean
  /** 轮廓色，默认读 `--agent-highlight`。 */
  tone?: string
  /** 等人确认时的轮廓色，默认读 `--agent-wait`。 */
  waitingTone?: string
  /** 角标文案；缺省用内置中文，传了就整组替换。 */
  badge?: AffordanceBadgeText
  /** 最短点亮时长，默认 1500ms。 */
  minOnMs?: number
  /** 无事多久收灯，默认 1000ms。 */
  idleMs?: number
  /**
   * 有新的顶层元素（`<dialog>.showModal()`、popover）出现时自动把自己抬回最上面。
   * 默认 true。宿主若自己接管了层序（例如把轮廓画进别的容器）可以关掉。
   */
  watchTopLayer?: boolean
}

export interface Affordances {
  mount(): void
  unmount(): void
  /** 运行时增删改选项；`enabled: false` 立即收灯。 */
  update(patch: Partial<AffordancesOptions>): void
  /** `update({ enabled })` 的简写。 */
  setEnabled(enabled: boolean): void
  /** 跟着 driver 的状态自动亮灭；返回退订函数。 */
  follow(source: StateSource): () => void
  /**
   * 把这个视觉层重新抬进 top layer 的最上层。
   *
   * 一般不用手动调：`watchTopLayer`（默认开）会盯着 `<dialog open>` 与所有
   * `toggle` / `beforetoggle`，新弹层一出现就自动抬回来。留这个方法是给
   * 没有事件可听的宿主兜底（第三方弹层、Canvas 里的自制弹窗）。
   */
  raise(): void
}

/** 实现见 [`./affordances`](./affordances.ts)：`createAffordances(options)`。 */

// ─────────────────────────────────────────────────────────────
// 12. 视觉层之二：逐组件高亮
//
// 和 affordances 是同一类东西：只读步骤与变更、只画像素，不参与任何决策。
// 区别是它要知道「这个 ref 对应页面上哪个元素」——而 ref → 元素是 UI 框架的
// 知识（core 的 `elementOf` 在 `@ui-sdk/vue/observe` 里）。所以这里不做解析，
// 只留一个 `resolve` 接缝：宿主给函数，包负责画、等一帧、收尾。
// ─────────────────────────────────────────────────────────────

/** 高亮要指向什么。宿主可以只传 `ref`，其余字段只用于文案与匹配。 */
export interface HighlightTarget {
  ref: string
  component?: string
  label?: string
  action?: string
}

/** 把 ref 解析成页面元素。返回 null/undefined 表示找不到（离页、已卸载）。 */
export type HighlightResolver = (target: HighlightTarget) => Element | null | undefined

/** 角标文案：`{verb}`、`{label}`、`{component}`、`{action}` 会被替换。 */
export type HighlightText = string | ((target: HighlightTarget) => string)

export interface HighlightOptions {
  document?: Document
  /** 默认 true。false 时 `mark()` 直接返回 false，不创建任何节点。 */
  enabled?: boolean
  /** 唯一必须由宿主提供的东西；不给则 `mark()` 永远返回 false。 */
  resolve?: HighlightResolver
  /** 高亮色，默认读 `--agent-highlight`。 */
  tone?: string
  /** 角标文案模板，默认 `agent {verb}「{label}」`。 */
  text?: HighlightText
  /** 动作 → 动词，用于 `{verb}`；默认内置 setValue/点击/选择等常用写法。 */
  verbs?: Record<string, string>
  /** 点亮后等多久再返回（让高亮先被看见），默认 180ms。 */
  dwellMs?: number
  /** 没等到变更时的兜底寿命，默认 3000ms。 */
  watchdogMs?: number
  /** 淡出时长，默认 700ms。 */
  fadeMs?: number
  /** 目标不在视口内时先滚过去，默认 true。 */
  scrollIntoView?: boolean
}

/** 能订阅变更的最小面：`driver.agent` 与测试替身都满足。 */
export interface ChangeFeed {
  subscribe(listener: (change: ObservedChange) => void): () => void
}

export interface Highlight {
  /** 按 ref 点亮，等一帧 + `dwellMs` 后返回是否真的点亮。给 `allow` 用。 */
  mark(target: HighlightTarget): Promise<boolean>
  /** 直接点亮一个已知元素（不需要 resolver），供宿主自己的提示用。 */
  markElement(el: Element, text?: string, options?: { dwellMs?: number }): Promise<boolean>
  /** 变更落地：把在途标记淡出。不传 `ref` 表示「任何一个 agent 变更都算」。 */
  settle(ref?: string): void
  /** 立刻抹掉所有标记（换路由时用）。 */
  clear(): void
  update(patch: Partial<HighlightOptions>): void
  setEnabled(enabled: boolean): void
  /** 跟着变更流自动 `settle`：只认 `source === "agent"`，返回退订函数。 */
  follow(source: ChangeFeed): () => void
  /** 把角标重新抬进 top layer（原生 `<dialog>.showModal()` 之后叫一声）。 */
  raise(): void
  destroy(): void
}

/** 实现见 [`./highlight`](./highlight.ts)：`createHighlight(options)`。 */

// ─────────────────────────────────────────────────────────────
// 13. WebMCP：把 driver 的三个方法交给浏览器内置 agent
//
// 纯 DOM，不认识框架；`document.modelContext` 是实验特性，所以宿主形状做成
// 最小面，测试可以塞一个假的。工具集合来自 core 的 `agentTools`，执行面直接
// 走 driver——策略、确认、任务作用域与桥 / MCP 完全一致。
// ─────────────────────────────────────────────────────────────

/** 浏览器 `document.modelContext` 的最小面。 */
export interface WebMcpToolHost {
  registerTool(tool: unknown, options: { signal: AbortSignal }): Promise<void> | void
}

export interface WebMcpOptions {
  /** 默认 `globalThis.document`。 */
  document?: Document
  /** 覆盖从 document 上探测到的 modelContext；测试或非标准宿主用。 */
  context?: WebMcpToolHost | null
  /** 外部的中止信号；触发时与 `dispose()` 等效。 */
  signal?: AbortSignal
  /** 单个工具注册失败时回调；默认忽略——一个被拒不该拖垮其余。 */
  onError?: (error: unknown, tool: string) => void
}

/** 注册结果：调用即注销（abort 掉传给宿主的 signal）。宿主不支持时是空操作。 */
export type WebMcpRegistration = () => void

/** 实现见 [`./webmcp`](./webmcp.ts)：`registerWebMcpTools(agent, options)`。 */

// ─────────────────────────────────────────────────────────────
// 14. 确认队列：单飞、可中止、宿主一卸载就收尾
//
// 和 UI 无关：宿主用 `subscribe` 把 pending 渲染成自己的框，用 `answer` 回答。
// 默认 `ready: false`（fail closed）：宿主明确报告「框已挂载」之前，
// `ask` 直接拒绝，不会让人白等一个没人能回答的问题。
// ─────────────────────────────────────────────────────────────

export interface ConfirmBrokerOptions {
  /** 开始时就绪吗？默认 false。 */
  ready?: boolean
}

export interface ConfirmBroker<Q = unknown> {
  /** 宿主确认 UI 是否已挂载。 */
  readonly ready: boolean
  /** 正等着回答的问题；null 表示没有。 */
  readonly pending: Q | null
  /**
   * 问一个问题，等人答。以下情况立刻 resolve(false)：宿主未就绪、
   * 已经有问题在等（单飞，不排队）、调用方的 signal 已 abort。
   */
  ask(question: Q, signal?: AbortSignal): Promise<boolean>
  /** 人点了允许 / 拒绝。没有在等的问题时是空操作。 */
  answer(ok: boolean): void
  /** 宿主挂载 / 卸载；卸载时把在等的问题按「拒绝」收尾。 */
  setReady(ready: boolean): void
  /** 订阅 pending 变化，用来驱动宿主的框。返回退订函数。 */
  subscribe(listener: (pending: Q | null) => void): () => void
  /** 清掉残留状态（测试或强制重置）；不改变 ready。 */
  reset(): void
}

/** 实现见 [`./confirm`](./confirm.ts)：`createConfirmBroker(options)`。 */
