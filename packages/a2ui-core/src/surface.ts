import {
  A2uiIntegrityError,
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
  ExecutionContext,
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
  /**
   * 把 `updateComponents` / `updateDataModel` 的图校验推迟到 `checkTopology()`。
   *
   * 流式 agent 会让一条 `updateComponents` 随着模型吐字不断变长，先生成的组件可能引用
   * 还没生成的子组件，也可能重写父节点把旧组件留在原处。协议对这两种中间态都是允许的
   * （`updateComponents` 是 upsert，没有删除组件的消息），所以逐条应用时不能按整树严格校验
   * —— 否则中间那几十帧会被整帧丢弃，界面要等到最后一条才出现。
   *
   * 打开后：一次投递里只要不含 `createSurface`，就用"进行中"的规则应用（放宽悬空引用、
   * 缺根、孤儿，未知组件仍然拒绝）；宿主在 agent 那一块闭合时调 `checkTopology()`，
   * 按整树严格规则复检一次。默认关闭，即每条消息都按整树严格校验。
   */
  deferTopology?: boolean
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
}

/**
 * "进行中"的校验规则：消息一条一条到、组件可能引用还没到的子组件。
 *
 * 与官方 `@a2ui/agent` 的 `IN_PROGRESS_VALIDATION` 逐项一致 —— 未知组件仍然拒绝，
 * 只有引用、根与可达性留到收尾时按整树检查。
 */
const IN_PROGRESS_VALIDATION = Object.freeze({
  allowDanglingReferences: true,
  allowMissingRoot: true,
  allowOrphanComponents: true,
  allowUnknownElements: false,
})

/** 只用到 web_core 组件模型的这几项；不依赖 `SurfaceModel` 的完整类型。 */
interface ComponentsModelApi {
  readonly size: number
  has(id: string): boolean
  validateTopology(options?: Record<string, unknown>): void
  detectCycles(options?: Record<string, unknown>): Set<string>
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
  /** 每个 surface 自上次 `checkTopology` 以来新增或替换的组件，收尾时只查它们的可达性。 */
  private readonly changed = new Map<string, Set<string>>()
  /**
   * 本次投递内已经报过的错误。同一次 `process()` 里 binder 可能对同一个组件求值两遍
   * （属性与校验各一遍），报出去就是两条一模一样的红字。
   */
  private reportedInBatch: Set<string> | undefined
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
    // 唯一的错误通道：组级 `onError` 既转发每个 surface 的 `onError`，也接住没有
    // surface 归属的处理器错误（例如建 surface 本身就失败）。再订阅 surface 自己的
    // 通道就会把同一条错误报给宿主两遍 —— 流式界面上这很容易变成几十条重复红字。
    const groupErrors = this.processor.model.onError.subscribe((payload: A2uiErrorPayload) => {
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
    const touched = this.trackComponents(inbound)
    const previous = this.beginBatch()
    try {
      this.processor.processMessages(inbound as ProcessableMessagePayload, this.executionContext(inbound, options))
    } catch (error) {
      this.emitError(toA2uiIssue(error))
      return
    } finally {
      this.endBatch(previous)
    }
    this.commitComponents(touched)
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
    const touched = this.trackComponents(inbound)
    const previous = this.beginBatch()
    try {
      await this.processor.processMessagesAsync(
        inbound as ProcessableMessagePayload,
        this.executionContext(inbound, options),
      )
    } catch (error) {
      this.emitError(toA2uiIssue(error))
      return
    } finally {
      this.endBatch(previous)
    }
    this.commitComponents(touched)
  }

  /**
   * 收尾校验：按整树严格规则复检一次，用于 `deferTopology` 打开时的"块闭合"。
   *
   * 两步，与官方 `@a2ui/agent` 的 `RendererState.checkTopology` 一致：
   *
   * 1. 整树引用完整性：根必须在、每个 `child` / `children` 都要解析得到、不能成环。
   * 2. 可达性：只查**自上次检查以来新增或替换**的组件。被父节点重写后留在原处的旧组件
   *    是协议允许的（没有任何消息能删除单个组件），不算错。
   *
   * 不传 `surfaceIds` 时检查全部 surface。失败报到 `onError`，不会回滚 —— 消息已经应用了。
   */
  checkTopology(surfaceIds?: readonly string[]): void {
    if (this.disposed) return
    const ids =
      surfaceIds === undefined ? [...new Set([...this.entries.keys(), ...this.changed.keys()])] : [...surfaceIds]
    for (const surfaceId of ids) {
      const entry = this.entries.get(surfaceId)
      if (!entry) continue
      const model = (entry.surface as unknown as { componentsModel: ComponentsModelApi }).componentsModel
      if (model.size === 0) continue
      const rootId = (entry.surface as unknown as { rootId?: string }).rootId || "root"
      try {
        model.validateTopology({ ...STRICT_VALIDATION, rootId, allowOrphanComponents: true })
        const reachable = model.detectCycles({ rootId })
        const unreachable = [...(this.changed.get(surfaceId) ?? [])].filter(
          (id) => model.has(id) && !reachable.has(id),
        )
        if (unreachable.length > 0) {
          unreachable.sort()
          throw new A2uiIntegrityError(
            `Component '${unreachable[0]}' is not reachable from '${rootId}' ` +
              `(Orphaned component '${unreachable[0]}' is not reachable from root)`,
            [unreachable[0]],
            "INTEGRITY_ERROR",
            { surfaceId },
          )
        }
      } catch (error) {
        this.emitError(toA2uiIssue(error, { surfaceId }))
      }
      this.changed.delete(surfaceId)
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
      entry.resolver.dispose()
      this.surfaceListeners.delete(id)
    }
    this.entries.clear()
    this.changed.clear()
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
    // surface 的错误已经由组级通道转发（`SurfaceGroupModel` 建 surface 时就订阅了
    // 每个 surface 的 `onError`），这里再订阅一次会把同一条错误报给宿主两遍。
    this.entries.set(surface.id, { surface, resolver, stopRootEffect })
    this.notifySurface(surface.id)
  }

  private detach(surfaceId: string): void {
    const entry = this.entries.get(surfaceId)
    if (!entry) return
    entry.stopRootEffect()
    entry.resolver.dispose()
    this.entries.delete(surfaceId)
    this.changed.delete(surfaceId)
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
    if (this.reportedInBatch) {
      const key = `${issue.code}\u0000${issue.surfaceId ?? ""}\u0000${issue.componentId ?? ""}\u0000${issue.message}`
      if (this.reportedInBatch.has(key)) return
      this.reportedInBatch.add(key)
    }
    this.options.onError?.(issue)
    for (const listener of [...this.errorListeners]) listener(issue)
  }

  /** 开一批去重窗口，返回上一层（嵌套投递时恢复用）。 */
  private beginBatch(): Set<string> | undefined {
    const previous = this.reportedInBatch
    this.reportedInBatch = new Set()
    return previous
  }

  private endBatch(previous: Set<string> | undefined): void {
    this.reportedInBatch = previous
  }

  private executionContext(messages: unknown, options?: A2uiProcessOptions): ExecutionContext {
    const lenient = this.options.deferTopology === true && !containsCreateSurface(messages)
    return {
      isUserActivated: options?.userActivated,
      ...(lenient ? { validationConfig: IN_PROGRESS_VALIDATION } : {}),
    }
  }

  /**
   * 记下这一批 `updateComponents` 的组件 id，应用成功后才并入 `changed`。
   *
   * 失败的一批会被渲染器整批拒绝，它带来的组件并不存在，所以不能提前记账；
   * 早记账只会让收尾校验去查一批不存在的 id（`model.has` 已经过滤，但还是不记账更干净）。
   */
  private trackComponents(messages: unknown): { surfaceId: string; ids: string[] }[] {
    if (this.options.deferTopology !== true) return []
    const list = Array.isArray(messages) ? messages : [messages]
    const touched: { surfaceId: string; ids: string[] }[] = []
    for (const message of list) {
      if (!isRecord(message)) continue
      const body = message.updateComponents
      if (!isRecord(body) || typeof body.surfaceId !== "string") continue
      const components = body.components
      if (!Array.isArray(components)) continue
      const ids = components
        .map((component) => (isRecord(component) && typeof component.id === "string" ? component.id : undefined))
        .filter((id): id is string => id !== undefined)
      touched.push({ surfaceId: body.surfaceId, ids })
    }
    return touched
  }

  private commitComponents(touched: { surfaceId: string; ids: string[] }[]): void {
    for (const { surfaceId, ids } of touched) {
      if (ids.length === 0) continue
      let set = this.changed.get(surfaceId)
      if (!set) {
        set = new Set()
        this.changed.set(surfaceId, set)
      }
      for (const id of ids) set.add(id)
    }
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

/**
 * 这一批里是否有 `createSurface`。
 *
 * `createSurface` 必须整棵成立（它是原子的，重复创建即报错），所以即使打开了
 * `deferTopology` 也按整树严格校验；只有会随流增长的 `updateComponents` /
 * `updateDataModel` 才走"进行中"的规则。
 */
function containsCreateSurface(messages: unknown): boolean {
  const list = Array.isArray(messages) ? messages : [messages]
  return list.some((message) => isRecord(message) && isRecord(message.createSurface))
}

function isThenable(value: unknown): value is Promise<void> {
  return typeof (value as { then?: unknown } | null)?.then === "function"
}
