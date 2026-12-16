import { createCoreAgent, type AgentFactory } from "./core-adapter"
import { DriverError } from "./errors"
import { createState } from "./state"
import { createWait } from "./wait"
import type {
  ActInput,
  ActOptions,
  ActOutcome,
  AgentAction,
  AgentStep,
  ConfirmRequest,
  DriverAgent,
  DriverErrorCode,
  DriverOptions,
  DriverPhase,
  DriverSource,
  DriverState,
  LocalDriver,
  PolicyContext,
  PolicyDecision,
  PolicyVerdict,
  RunInfo,
  StepDecision,
  TaskInfo,
  TaskScope,
} from "./types"

/** 一次 act 的记账。core 每放行一步都会回到 `allow`，这些就是那一步的上下文。 */
type RunRecord = {
  id: string
  taskId?: string
  source: DriverSource
  steps: number
  step: number
  startedAt: number
  /** 这一次 act 的确认上限：`ActOptions.confirmTimeout` 覆盖构造期默认。 */
  confirmTimeoutMs: number
  controller: AbortController
  decisions: StepDecision[]
  /** 同一个 step 对象只处理一次：core 在不同路径上可能连问两遍。 */
  asked: WeakSet<AgentAction>
  /** 策略层拦下的第一步；有值就不再往下跑，整次 act 以它失败。 */
  stop: { code: DriverErrorCode; message: string; step: AgentStep } | null
}

type TaskEntry = {
  id: string
  label: string
  startedAt: number
  acts: number
}

type Answer = { ok: true } | { ok: false; code: DriverErrorCode; message: string }

/** 任务开着却一直没动静，多久算调用方忘了 end。 */
const TASK_IDLE = 120_000

/** 两次 act 相隔多久内、又没包任务，才值得说一句「灯灭过」。 */
const HINT_WINDOW = 30_000

const NO_TASK_HINT =
  '这次调用没有包任务，页面上的「agent 正在操作」提示已在两次调用之间熄灭。如果还在同一次请求里，先 page_task {op:"begin", label:"…"} 再继续。'

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

function describe(step: AgentAction): string {
  return `${step.label ?? step.ref} · ${step.action}`
}

function toAgentStep(step: AgentAction): AgentStep {
  return { ref: step.ref, action: step.action, args: step.args }
}

/**
 * 真正的实现。`createDriver` 只是把默认的 core 工厂填进来。
 *
 * 抽出 `buildDriver` 是为了让测试能塞一个假 agent：driver 的价值几乎全在「谁被放行、
 * 什么时候问人、失败了怎么报」，这些不需要真的渲染 ui-sdk 组件就能验证。
 */
export function buildDriver(
  options: DriverOptions = {},
  factory: AgentFactory = createCoreAgent,
): LocalDriver {
  const store = createState(options.notify)
  const runs: RunRecord[] = []
  const tasks: TaskEntry[] = []

  const confirmTimeoutMs = options.confirmTimeoutMs ?? options.timeoutMs ?? 300_000
  const taskIdleMs = TASK_IDLE

  let disposed = false
  let waiting: ConfirmRequest | null = null
  /** 没有确认框的「请人操作」：只换颜色，不占用 waiting 槽。 */
  let attention = false
  let seq = 0
  let taskTimer: ReturnType<typeof setTimeout> | undefined
  /** 上一次 act 结束的时间，用来识别「连续调用却没包任务」。 */
  let lastActEndedAt = 0

  const nextId = (prefix: string) => `${prefix}-${++seq}`
  const current = (): RunRecord | undefined => runs[runs.length - 1]

  function taskInfo(): TaskInfo | null {
    const entry = tasks[tasks.length - 1]
    if (!entry) {
      return null
    }
    return { id: entry.id, label: entry.label, ageMs: Date.now() - entry.startedAt, acts: entry.acts }
  }

  function runInfo(run: RunRecord): RunInfo {
    return {
      id: run.id,
      ...(run.taskId === undefined ? {} : { taskId: run.taskId }),
      steps: run.steps,
      step: run.step,
      ageMs: Date.now() - run.startedAt,
    }
  }

  function syncPhase(): void {
    const busy = runs.length > 0 || tasks.length > 0
    const phase: DriverPhase = disposed
      ? "disposed"
      : waiting !== null || attention
        ? "waiting"
        : busy
          ? "busy"
          : "idle"
    store.patch({
      phase,
      task: taskInfo(),
      depth: tasks.length,
      run: runs.length > 0 ? runInfo(runs[runs.length - 1]) : null,
      waiting,
    })
  }

  /** 任务里的每次动作都续一次寿命，忘了 end 也不会永远亮着。 */
  function touchTask(): void {
    if (taskTimer !== undefined) {
      clearTimeout(taskTimer)
      taskTimer = undefined
    }
    if (tasks.length === 0) {
      return
    }
    taskTimer = setTimeout(() => {
      tasks.length = 0
      attention = false
      syncPhase()
    }, taskIdleMs)
  }

  async function humanPresent(): Promise<boolean> {
    if (!options.presence) {
      return true
    }
    try {
      return Boolean(await options.presence())
    } catch {
      return false
    }
  }

  async function classify(
    step: AgentAction,
    run: RunRecord,
    present: boolean,
  ): Promise<{ verdict: PolicyVerdict; reason?: string }> {
    const context: PolicyContext = {
      source: run.source,
      task: taskInfo(),
      present,
      marked: Boolean(step.confirm),
    }

    const configured = options.policy
    let raw: PolicyDecision | undefined
    if (typeof configured === "function") {
      raw = await configured(step, context)
    } else if (configured) {
      raw = await configured.classify(step, context)
    }

    const decision: { verdict: PolicyVerdict; reason?: string } =
      raw === undefined
        ? { verdict: (step.confirm ? "confirm" : "allow") as PolicyVerdict }
        : typeof raw === "string"
          ? { verdict: raw }
          : raw

    // 逃生口在策略之后：两者都通过才放行。返回 false 视为拒绝，不再问人。
    // 策略已经 deny 的步骤不再问 allow —— 它的答案会被忽略，而 allow 往往有可见副作用
    // （示例页就是在 allow 里先高亮再改），让注定失败的步骤闪一下是误导。
    if (decision.verdict !== "deny" && options.allow) {
      const ok = await options.allow(step, { signal: run.controller.signal, source: run.source })
      if (!ok) {
        return { verdict: "deny", reason: "allow 钩子拒绝" }
      }
    }

    return decision
  }

  async function ask(request: ConfirmRequest, signal: AbortSignal, run: RunRecord): Promise<Answer> {
    const handler = options.confirm
    if (!handler) {
      return {
        ok: false,
        code: "needs-person",
        message: `「${request.sentence}」需要人确认，但宿主没有配置 confirm。`,
      }
    }

    const waitMs = run.confirmTimeoutMs
    const controller = new AbortController()
    let why: "timeout" | "caller" | null = null

    const onCallerAbort = () => {
      why ??= "caller"
      controller.abort()
    }
    if (signal.aborted) {
      onCallerAbort()
    } else {
      signal.addEventListener("abort", onCallerAbort, { once: true })
    }

    const timer = setTimeout(() => {
      why ??= "timeout"
      controller.abort()
    }, waitMs)

    const aborted = new Promise<boolean>((resolve) => {
      if (controller.signal.aborted) {
        resolve(false)
        return
      }
      controller.signal.addEventListener("abort", () => resolve(false), { once: true })
    })

    let answered = false
    try {
      answered = await Promise.race([
        Promise.resolve(handler({ ...request, signal: controller.signal })).then(
          (value) => Boolean(value),
          () => false,
        ),
        aborted,
      ])
    } finally {
      clearTimeout(timer)
      signal.removeEventListener("abort", onCallerAbort)
    }

    if (answered) {
      return { ok: true }
    }
    if (why === "timeout") {
      return {
        ok: false,
        code: "timeout",
        message: `「${request.sentence}」等人确认超过 ${waitMs}ms。`,
      }
    }
    if (why === "caller") {
      return { ok: false, code: "refused", message: `「${request.sentence}」被调用方取消。` }
    }
    return { ok: false, code: "refused", message: `人拒绝了「${request.sentence}」` }
  }

  function buildRequest(step: AgentAction, run: RunRecord): ConfirmRequest {
    return {
      id: nextId("confirm"),
      sentence: step.confirm ?? `允许「${describe(step)}」？`,
      component: step.component,
      ...(step.label === undefined ? {} : { label: step.label }),
      action: step.action,
      args: step.args,
      source: run.source,
      task: taskInfo(),
      signal: run.controller.signal,
    }
  }

  function record(
    run: RunRecord,
    step: AgentAction,
    verdict: PolicyVerdict,
    by: StepDecision["by"],
    reason: string | undefined,
    startedAt: number,
  ): void {
    run.decisions.push({
      step: run.decisions.length,
      ref: step.ref,
      component: step.component,
      action: step.action,
      verdict,
      ...(reason === undefined ? {} : { reason }),
      by,
      durationMs: Date.now() - startedAt,
    })
  }

  /**
   * core 在跑每一步之前都会 await 它。这里就是三道闸门的唯一汇合点：
   * 策略 → 在场检查 → 人确认；任何一道不过，这一步不会发生。
   */
  async function allowStep(
    step: AgentAction,
    _context: { signal: AbortSignal },
  ): Promise<boolean> {
    const run = current()
    if (!run) {
      return true
    }
    if (run.asked.has(step)) {
      return true
    }
    run.asked.add(step)
    run.step += 1
    store.patch({ run: runInfo(run) })

    if (options.onStep) {
      try {
        options.onStep(step, {
          source: run.source,
          ...(run.taskId === undefined ? {} : { taskId: run.taskId }),
          index: run.step,
        })
      } catch {
        // 观察者的问题不能改变这一步的裁决
      }
    }

    const startedAt = Date.now()
    const present = await humanPresent()

    let decision: { verdict: PolicyVerdict; reason?: string }
    try {
      decision = await classify(step, run, present)
    } catch (error) {
      decision = { verdict: "deny", reason: messageOf(error) }
    }

    if (decision.verdict === "deny") {
      record(run, step, "deny", "policy", decision.reason, startedAt)
      run.stop = {
        code: "denied",
        message: `策略拒绝「${describe(step)}」${decision.reason ? `：${decision.reason}` : ""}`,
        step: toAgentStep(step),
      }
      return false
    }

    if (decision.verdict === "allow") {
      record(run, step, "allow", "policy", decision.reason, startedAt)
      return true
    }

    if (!present) {
      record(run, step, "confirm", "policy", "presence 为假", startedAt)
      run.stop = {
        code: "needs-person",
        message: `「${describe(step)}」需要人确认，但页面上没有人。`,
        step: toAgentStep(step),
      }
      return false
    }

    const request = buildRequest(step, run)
    waiting = request
    attention = false
    syncPhase()

    const answer = await ask(request, stepSignal(request), run)

    waiting = null
    attention = false

    if (answer.ok) {
      record(run, step, "confirm", "person", decision.reason, startedAt)
      syncPhase()
      return true
    }

    record(run, step, "confirm", "person", answer.message, startedAt)
    run.stop = { code: answer.code, message: answer.message, step: toAgentStep(step) }
    syncPhase()
    return false
  }

  /** 确认请求自带 run 的 signal；单独包一层是为了让语义清楚。 */
  function stepSignal(request: ConfirmRequest): AbortSignal {
    return request.signal
  }

  async function act(input: ActInput, actOptions: ActOptions = {}): Promise<ActOutcome> {
    if (disposed) {
      throw new DriverError("disposed", "driver 已 dispose，不能再调用 act。")
    }
    if (!input || !Array.isArray(input.steps)) {
      throw new DriverError("invalid", "act 需要 { steps: [...] }。")
    }

    const open = tasks[tasks.length - 1]
    const target = actOptions.task === undefined ? open : tasks.find((entry) => entry.id === actOptions.task)
    if (actOptions.task !== undefined && !target) {
      throw new DriverError("invalid", `找不到任务 ${actOptions.task}。`)
    }

    const controller = new AbortController()
    const external = actOptions.signal
    const relay = () => controller.abort()
    if (external) {
      if (external.aborted) {
        relay()
      } else {
        external.addEventListener("abort", relay, { once: true })
      }
    }

    attention = false

    const run: RunRecord = {
      id: nextId("run"),
      ...(target === undefined ? {} : { taskId: target.id }),
      source: actOptions.source ?? "embedded",
      steps: input.steps.length,
      step: 0,
      startedAt: Date.now(),
      confirmTimeoutMs: actOptions.confirmTimeout ?? confirmTimeoutMs,
      controller,
      decisions: [],
      asked: new WeakSet<AgentAction>(),
      stop: null,
    }

    runs.push(run)
    syncPhase()
    touchTask()

    try {
      const result = await core.act({ steps: input.steps }, { signal: controller.signal })
      if (run.stop) {
        throw new DriverError(run.stop.code, run.stop.message, { step: run.stop.step })
      }
      return {
        ...result,
        runId: run.id,
        ...(target === undefined ? {} : { taskId: target.id }),
        decisions: run.decisions,
        ...(target === undefined &&
        lastActEndedAt > 0 &&
        run.startedAt - lastActEndedAt < HINT_WINDOW
          ? { hint: NO_TASK_HINT }
          : {}),
      }
    } finally {
      lastActEndedAt = Date.now()
      if (external) {
        external.removeEventListener("abort", relay)
      }
      const index = runs.indexOf(run)
      if (index >= 0) {
        runs.splice(index, 1)
      }
      if (target) {
        target.acts += 1
      }
      syncPhase()
      touchTask()
    }
  }

  function beginTask(label = ""): TaskInfo {
    if (disposed) {
      throw new DriverError("disposed", "driver 已 dispose，不能再开任务。")
    }
    const entry: TaskEntry = { id: nextId("task"), label: label.trim(), startedAt: Date.now(), acts: 0 }
    tasks.push(entry)
    touchTask()
    syncPhase()
    return { id: entry.id, label: entry.label, ageMs: 0, acts: 0 }
  }

  function endTask(): TaskInfo {
    if (disposed) {
      throw new DriverError("disposed", "driver 已 dispose。")
    }
    const entry = tasks.pop()
    if (!entry) {
      throw new DriverError("invalid", "任务没开，不需要 end。要包任务先 begin。")
    }
    touchTask()
    syncPhase()
    return {
      id: entry.id,
      label: entry.label,
      ageMs: Date.now() - entry.startedAt,
      acts: entry.acts,
    }
  }

  function taskStatus(): { open: boolean; label: string; depth: number; ageMs: number } {
    const entry = tasks[tasks.length - 1]
    return {
      open: tasks.length > 0,
      label: entry?.label ?? "",
      depth: tasks.length,
      ageMs: entry ? Date.now() - entry.startedAt : 0,
    }
  }

  function scopeOf(entry: TaskEntry): TaskScope {
    return {
      id: entry.id,
      label: entry.label,
      act: (input, actOptions) => act(input, { ...actOptions, task: entry.id }),
      attention: () => {
        attention = true
        touchTask()
        syncPhase()
      },
    }
  }

  async function runInTask<T>(label: string, body: (scope: TaskScope) => Promise<T>): Promise<T> {
    if (disposed) {
      throw new DriverError("disposed", "driver 已 dispose，不能再开任务。")
    }
    const entry: TaskEntry = { id: nextId("task"), label: label.trim(), startedAt: Date.now(), acts: 0 }
    tasks.push(entry)
    touchTask()
    syncPhase()
    try {
      return await body(scopeOf(entry))
    } finally {
      const index = tasks.indexOf(entry)
      if (index >= 0) {
        tasks.splice(index, 1)
      }
      touchTask()
      syncPhase()
    }
  }

  function dispose(): void {
    if (disposed) {
      return
    }
    disposed = true
    for (const run of runs) {
      run.controller.abort()
    }
    runs.length = 0
    tasks.length = 0
    waiting = null
    attention = false
    if (taskTimer !== undefined) {
      clearTimeout(taskTimer)
      taskTimer = undefined
    }
    syncPhase()
  }

  const core = factory(allowStep, options.timeoutMs)

  const wait = createWait({
    snapshot: () => core.snapshot(),
    subscribe: (listener) => core.subscribe(listener),
    state: () => store.get(),
    alive: () => !disposed,
  })

  const agent: DriverAgent = {
    snapshot: () => core.snapshot(),
    query: (input) => core.query(input),
    act,
    subscribe: (listener) => core.subscribe(listener),
    tools: core.tools,
  }

  return {
    agent,
    task: { begin: beginTask, end: endTask, status: taskStatus, run: runInTask },
    get state(): DriverState {
      return store.get()
    },
    wait,
    dispose,
    subscribe: (listener) => store.subscribe(listener),
  }
}

export function createDriver(options?: DriverOptions): LocalDriver {
  return buildDriver(options, createCoreAgent)
}
