import {
  MessageProcessor,
  NodeResolver,
  RELAXED_VALIDATION,
  STRICT_VALIDATION,
  effect,
  getValue,
  peekValue,
} from "./adapter"
import type {
  A2uiErrorPayload,
  Catalog,
  ComponentNode,
  ProcessableMessagePayload,
  RendererCapabilities,
  SurfaceModel,
} from "./adapter"
import { uiSdkCatalog } from "./catalog/catalog"
import { A2uiRenderError, fromErrorPayload, toA2uiIssue, type A2uiIssue } from "./errors"
import type { A2uiOutboundMessage } from "./outbound"
import type { A2uiAction, Unsubscribe } from "./types"

export interface A2uiSurfaceStoreOptions {
  /** 处理器可用的 catalog。默认只有 `uiSdkCatalog`；多 catalog 时按 id 解析。 */
  catalogs?: readonly Catalog<any, any>[]
  /** 任意 surface 的 action 都会到这里，宿主通常在这里发回 agent。 */
  onAction?: (action: A2uiAction) => void | Promise<void>
  /** 协议校验失败、处理异常、渲染异常、agent 调用失败都会到这里。 */
  onError?: (issue: A2uiIssue) => void
  /**
   * 出站消息通道：action / callAgentFunction / rendererFunctionResponse / error。
   *
   * 传了它就等于接上了 agent 传输（`toWireMessage()` 转成 wire 信封后发出去）；
   * 不传也不订阅时，本地没实现的函数调用会立刻失败，而不是等 30 秒超时。
   */
  onOutbound?: (message: A2uiOutboundMessage) => void | Promise<void>
  /**
   * `callAgentFunction` 的超时毫秒数，默认 30000。
   * 超过就按 `TIMEOUT` 失败，并把错误报到 `onError`。
   */
  agentCallTimeoutMs?: number
  /**
   * 是否按 strict 规则校验 payload。默认 `true`。
   * 关闭后只做结构校验，适合接入还在调试期的 agent。
   */
  strict?: boolean
}

/**
 * 生成渲染器能力声明的选项。
 *
 * 本包只实现 1.0 一套协议，所以默认只报 `"1.0"`；要连其它版本一起报时显式传 `versions`。
 */
export interface A2uiCapabilitiesOptions {
  /** 要报出的协议版本，至少一项。默认 `["1.0"]`。 */
  versions?: string[]
  /**
   * 是否把 catalog 的完整定义内联进声明。
   *
   * 1.0 下就是每个 catalog 的 `toJson()` 文档 —— agent 拿到它能直接生成符合自定义组件的 payload，
   * 代价是声明体积随 catalog 增长。
   */
  includeInlineCatalogs?: boolean
}

/** 单次投递的执行上下文。 */
export interface A2uiProcessOptions {
  /**
   * 本次消息是否发生在用户手势里。
   *
   * `requiresUserActivation` 的函数（如 `openUrl`）只在为 `true` 时执行；
   * 由 `process()` 投递的普通消息默认是 `false`。
   */
  userActivated?: boolean
}

interface SurfaceEntry {
  surface: SurfaceModel
  resolver: NodeResolver
  stopRootEffect: () => void
  stopErrorSubscription: Unsubscribe
}

/**
 * surface 的生命周期容器。
 *
 * 它只做三件事：把消息交给 `MessageProcessor`、为每个 surface 建一棵
 * `NodeResolver` 树、在树被替换时通知订阅者。框架无关：
 * 变更通过 `subscribeSurface` 回调发出，Vue 层自己转成 `shallowRef`。
 *
 * 协议的双向 RPC 也在这里接线：出站消息统一走 `onOutbound`，
 * 入站的 `agentFunctionResponse` 由 `process()` 原样投递。
 */
export class A2uiSurfaceStore {
  readonly processor: MessageProcessor

  private readonly options: A2uiSurfaceStoreOptions
  private readonly entries = new Map<string, SurfaceEntry>()
  private readonly surfaceListeners = new Map<string, Set<() => void>>()
  private readonly actionListeners = new Set<(action: A2uiAction) => void>()
  private readonly errorListeners = new Set<(issue: A2uiIssue) => void>()
  private readonly outboundListeners = new Set<(message: A2uiOutboundMessage) => void | Promise<void>>()
  private readonly stopGroupErrorSubscription: Unsubscribe
  private disposed = false

  constructor(options: A2uiSurfaceStoreOptions = {}) {
    this.options = options
    const catalogs = [...(options.catalogs ?? [uiSdkCatalog])]

    this.processor = new MessageProcessor(
      catalogs,
      // action 不走 actionHandler：开启 unifiedOutbound 后 action 会作为信封从
      // 出站通道出来，语义和 wire 形态都由同一处派生，不会重复派发。
      undefined,
      {
        version: "1.0",
        // 错误交回宿主，不让一条坏消息炸掉整棵界面。
        reportErrorsOnly: true,
        outboundListener: (message) => this.handleOutbound(message as unknown as Record<string, unknown>),
        // 让 action / error 也走同一条出站通道，宿主拿到的是协议原样信封。
        unifiedOutbound: true,
        ...(options.agentCallTimeoutMs === undefined ? {} : { defaultTimeoutMs: options.agentCallTimeoutMs }),
        validationConfig: options.strict === false ? RELAXED_VALIDATION : STRICT_VALIDATION,
      },
    )

    this.processor.onSurfaceCreated((surface) => this.attach(surface))
    this.processor.onSurfaceDeleted((id) => this.detach(id))
    // 无 surface 归属的处理器错误（例如建 surface 时就失败了）只能从组级通道拿到。
    const groupErrors = this.processor.model.onError.subscribe((payload) => {
      this.emitError(fromErrorPayload(payload))
    })
    this.stopGroupErrorSubscription = () => groupErrors.unsubscribe()
  }

  /**
   * 投递一条或一批 A2UI 消息（`createSurface` / `updateComponents` / `updateDataModel` /
   * `deleteSurface` / `agentFunctionResponse`）。
   *
   * 同步返回。批次里如果有 `callRendererFunction`，本地函数会在后台执行，
   * 回执照样从 `onOutbound` 出来 —— 需要等它跑完（例如测试、卸载前的收尾）用 `processAsync()`。
   */
  process(messages: unknown, options?: A2uiProcessOptions): void {
    if (this.disposed) {
      this.emitError({ code: "DISPOSED", message: "A2uiSurfaceStore has been disposed" })
      return
    }
    const inbound = withoutIncompleteDataModel(messages)
    if (inbound === undefined) return
    try {
      this.processor.processMessages(inbound as ProcessableMessagePayload, this.executionContext(options))
    } catch (error) {
      this.emitError(toA2uiIssue(error))
    }
  }

  /**
   * 异步投递：等批次里的 `callRendererFunction` 全部执行完再 resolve。
   *
   * `rendererFunctionResponse` 仍然从 `onOutbound` 出来（协议只有一条出站通道），
   * 这里只负责等它完成，不重复交付一遍。
   */
  async processAsync(messages: unknown, options?: A2uiProcessOptions): Promise<void> {
    if (this.disposed) {
      this.emitError({ code: "DISPOSED", message: "A2uiSurfaceStore has been disposed" })
      return
    }
    const inbound = withoutIncompleteDataModel(messages)
    if (inbound === undefined) return
    try {
      await this.processor.processMessagesAsync(inbound as ProcessableMessagePayload, this.executionContext(options))
    } catch (error) {
      this.emitError(toA2uiIssue(error))
    }
  }

  /** 当前根节点；surface 未创建或已删除时为 `undefined`。 */
  getRoot(surfaceId: string): ComponentNode | undefined {
    return this.entries.get(surfaceId)?.resolver.rootNode
      ? peekValue(this.entries.get(surfaceId)!.resolver.rootNode)
      : undefined
  }

  hasSurface(surfaceId: string): boolean {
    return this.entries.has(surfaceId)
  }

  get surfaceIds(): string[] {
    return [...this.entries.keys()]
  }

  /** 订阅某个 surface 的树变更（根节点被替换）。返回取消订阅函数。 */
  subscribeSurface(surfaceId: string, listener: () => void): Unsubscribe {
    let listeners = this.surfaceListeners.get(surfaceId)
    if (!listeners) {
      listeners = new Set()
      this.surfaceListeners.set(surfaceId, listeners)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) this.surfaceListeners.delete(surfaceId)
    }
  }

  /** 订阅所有 action，例如给一个 `<A2uiSurface>` 之外的日志面板用。 */
  subscribeActions(listener: (action: A2uiAction) => void): Unsubscribe {
    this.actionListeners.add(listener)
    return () => {
      this.actionListeners.delete(listener)
    }
  }

  subscribeErrors(listener: (issue: A2uiIssue) => void): Unsubscribe {
    this.errorListeners.add(listener)
    return () => {
      this.errorListeners.delete(listener)
    }
  }

  /**
   * 追加一个出站观察者（调试面板、日志），不能替代 `onOutbound`。
   *
   * 传输只有一条：宿主在构造时传 `onOutbound` 并在那里发消息。
   */
  subscribeOutbound(listener: (message: A2uiOutboundMessage) => void | Promise<void>): Unsubscribe {
    this.outboundListeners.add(listener)
    return () => {
      this.outboundListeners.delete(listener)
    }
  }

  /** 数据模型读取，供宿主做"提交前看一下表单"这类只读检查。 */
  readData(surfaceId: string, path: string): unknown {
    return this.entries.get(surfaceId)?.surface.dataModel.get(path)
  }

  /**
   * 渲染器能力声明（协议里 renderer → agent 的方向）。
   *
   * 宿主在握手时把它发给 agent：agent 据此知道这份界面支持哪些 catalog、
   * 每个 catalog 里有哪些组件和函数。协议本身没有入站的"请报能力"消息，
   * 所以这是宿主主动调用的只读方法，不参与消息流。
   */
  getRendererCapabilities(options: A2uiCapabilitiesOptions = {}): RendererCapabilities {
    return this.processor.getRendererCapabilities({
      versions: options.versions ?? ["1.0"],
      ...(options.includeInlineCatalogs === undefined
        ? {}
        : { includeInlineCatalogs: options.includeInlineCatalogs }),
    })
  }

  /**
   * 当前渲染器持有的数据模型快照。
   *
   * `sendDataModel` 为真的 surface 才有；多个 surface 时后建的覆盖先建的（与 web_core 一致）。
   */
  getRendererDataModel(version?: string): Record<string, unknown> | undefined {
    return this.processor.getRendererDataModel(version)
  }

  /**
   * 运行时追加一个 catalog。
   *
   * 构造之后再注册自定义组件时用：调用后新 `createSurface`、渲染器函数调用、
   * `getRendererCapabilities()` 都能看到它。两条边界要记住（都是 web_core 的语义）：
   * 已经建好的 surface 仍只用它创建时那批 catalog；同一个 id 再注册会抛 `A2uiCatalogError`。
   * 要改定义就用 `uiSdkCatalog.derive({ catalogId })` 换个 id（注意它不继承 instructions）。
   */
  addCatalog(catalog: Catalog<any, any>): void {
    this.processor.addCatalog(catalog)
  }

  /** 当前生效的 catalog 列表（顺序与解析优先级一致）。 */
  get catalogs(): readonly Catalog<any, any>[] {
    return this.processor.catalogs
  }

  /**
   * 取消某个 surface 上所有挂起的 agent 调用（每个都以 `CANCELLED` 失败）。
   *
   * `deleteSurface` 已经会自动取消；手动保留 surface 但想作废在途请求时用这个。
   */
  cancelSurfaceCalls(surfaceId: string): void {
    this.processor.rpc.cancelSurfaceCalls(surfaceId)
  }

  deleteSurface(surfaceId: string): void {
    if (!this.hasSurface(surfaceId)) return
    this.processor.model.deleteSurface(surfaceId)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stopGroupErrorSubscription()
    for (const [id, entry] of this.entries) {
      entry.stopRootEffect()
      entry.stopErrorSubscription()
      entry.resolver.dispose()
      this.surfaceListeners.delete(id)
    }
    this.entries.clear()
    this.actionListeners.clear()
    this.errorListeners.clear()
    this.outboundListeners.clear()
    this.processor.dispose()
  }

  private attach(surface: SurfaceModel): void {
    const resolver = new NodeResolver(surface)
    const stopRootEffect = effect(() => {
      // getValue 建立订阅；peekValue 读取不重复订阅。
      getValue(resolver.rootNode)
      this.notifySurface(surface.id)
    })
    // 求值期 / action 期的错误（含 agent 调用超时、被取消）只走 surface 自己的通道。
    const surfaceErrors = surface.onError.subscribe((payload: A2uiErrorPayload) => {
      this.emitError(fromErrorPayload(payload))
    })
    const stopErrorSubscription = () => surfaceErrors.unsubscribe()
    this.entries.set(surface.id, { surface, resolver, stopRootEffect, stopErrorSubscription })
    this.notifySurface(surface.id)
  }

  private detach(surfaceId: string): void {
    const entry = this.entries.get(surfaceId)
    if (!entry) return
    entry.stopRootEffect()
    entry.stopErrorSubscription()
    entry.resolver.dispose()
    this.entries.delete(surfaceId)
    this.notifySurface(surfaceId)
  }

  private notifySurface(surfaceId: string): void {
    const listeners = this.surfaceListeners.get(surfaceId)
    if (!listeners) return
    for (const listener of [...listeners]) listener()
  }

  private emitAction(action: A2uiAction): void {
    this.options.onAction?.(action)
    for (const listener of [...this.actionListeners]) listener(action)
  }

  private emitError(issue: A2uiIssue): void {
    this.options.onError?.(issue)
    for (const listener of [...this.errorListeners]) listener(issue)
  }

  private executionContext(options?: A2uiProcessOptions): { isUserActivated?: boolean } {
    return { isUserActivated: options?.userActivated }
  }

  /**
   * web_core 的出站信封 → `A2uiOutboundMessage`。
   *
   * 返回值交给 `MessageProcessor`：`callAgentFunction` 会把监听器的 Promise 接在
   * 挂起调用上，传输抛错能立刻让调用失败，而不是干等超时。
   */
  private handleOutbound(message: Record<string, unknown>): void | Promise<void> {
    if (this.disposed) return

    const action = message.action
    if (isRecord(action)) {
      const payload = action as A2uiAction
      // 语义钩子（onAction）与传输通道（onOutbound）各取所需：
      // 同一个 action 两边都会到，但只有 onOutbound 那一份是协议原样信封。
      this.emitAction(payload)
      return this.deliver({ type: "action", action: payload })
    }

    const call = message.callAgentFunction
    if (isRecord(call)) {
      const callFunction = isRecord(call.callFunction) ? call.callFunction : {}
      const name = callFunction["@call"] ?? callFunction.call
      const surfaceId = String(call.surfaceId ?? "")
      const outbound: A2uiOutboundMessage = {
        type: "callAgentFunction",
        surfaceId,
        functionCallId: String(call.functionCallId ?? ""),
        call: {
          name: typeof name === "string" ? name : "",
          catalogId: typeof callFunction.catalogId === "string" ? callFunction.catalogId : undefined,
          args: isRecord(callFunction.args) ? { ...callFunction.args } : {},
        },
      }
      if (!this.hasOutboundSink) {
        // 协议要求这个调用必须有人接；没有传输就立刻失败，别让按钮转 30 秒。
        throw new A2uiRenderError(
          "NO_OUTBOUND",
          `Function '${outbound.call.name}' is not implemented locally and no agent transport is attached. ` +
            "Pass onOutbound to createA2ui() and forward the message to your agent.",
          { surfaceId },
        )
      }
      return this.deliver(outbound)
    }

    const response = message.rendererFunctionResponse
    if (isRecord(response)) {
      return this.deliver({
        type: "rendererFunctionResponse",
        functionCallId: String(response.functionCallId ?? ""),
        value: response.value,
        error: isRecord(response.error)
          ? { code: String(response.error.code ?? ""), message: String(response.error.message ?? "") }
          : undefined,
      })
    }

    const error = message.error
    if (isRecord(error)) {
      return this.deliver({
        type: "error",
        code: String(error.code ?? ""),
        message: String(error.message ?? ""),
        surfaceId: typeof error.surfaceId === "string" ? error.surfaceId : undefined,
        functionCallId: typeof error.functionCallId === "string" ? error.functionCallId : undefined,
        path: typeof error.path === "string" ? error.path : undefined,
      })
    }
  }

  private get hasOutboundSink(): boolean {
    return Boolean(this.options.onOutbound) || this.outboundListeners.size > 0
  }

  /**
   * 发出站消息。监听器抛错会往上冒：`callAgentFunction` 靠它把传输故障立刻变成调用失败。
   */
  private deliver(message: A2uiOutboundMessage): void | Promise<void> {
    const pending: Promise<void>[] = []
    const direct = this.options.onOutbound
    if (direct) {
      const result = direct(message)
      if (isThenable(result)) pending.push(result)
    }
    for (const listener of [...this.outboundListeners]) {
      const result = listener(message)
      if (isThenable(result)) pending.push(result)
    }
    if (pending.length === 0) return
    return pending.length === 1 ? pending[0] : Promise.all(pending).then(() => undefined)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/**
 * 丢掉流式解析器吐出的半成品 `updateDataModel`。
 *
 * 为什么会遇到：协议把 `updateDataModel` 当作"会增长"的消息，agent 端解析器在它还没写完时
 * 就发一帧（`@a2ui/agent` 的 `DirectJsonResponseStream` 就是这么做的），最早那一帧只有
 * `version + surfaceId`。而按协议 `value` 是必填（`required: ["surfaceId", "value"]`），
 * 这一帧并不是合法消息。
 *
 * 照 web_core 的语义套上去会很糟：缺 `path` 表示"整份数据模型"，于是根被设成 `undefined`
 * —— 表现是表单被清空、所有 `@path` 绑定取不到值、`@checks` 里的 `required` / `regex`
 * 收到 `value: undefined` 后抛 EXPRESSION_ERROR（`Validation failed for function 'required':
 * [{ path: ["value"] }]`）。
 *
 * 同一段数据后面必然还会以完整形态再来一次，所以丢掉这一帧不影响最终状态。
 * `value: null` 是协议里合法的"删除该键"，用 `hasOwnProperty` 判断才不会误杀。
 *
 * 返回 `undefined` 表示"整条都要丢"（单条消息时）。
 */
function withoutIncompleteDataModel(messages: unknown): unknown {
  if (Array.isArray(messages)) return messages.filter((message) => !isIncompleteDataModel(message))
  return isIncompleteDataModel(messages) ? undefined : messages
}

function isIncompleteDataModel(message: unknown): boolean {
  if (!isRecord(message)) return false
  const body = message.updateDataModel
  if (!isRecord(body)) return false
  return !Object.prototype.hasOwnProperty.call(body, "value")
}

function isThenable(value: unknown): value is Promise<void> {
  return typeof (value as { then?: unknown } | null)?.then === "function"
}
