import { DriverError } from "./errors"
import type {
  AgentComponent,
  DriverState,
  ObservedChange,
  WaitCondition,
  WaitOptions,
  WaitResult,
} from "./types"

export interface WaitDeps {
  snapshot(): AgentComponent[]
  subscribe(listener: (change: ObservedChange) => void): () => void
  state(): DriverState
  alive(): boolean
}

const DEFAULT_TIMEOUT = 5000
const DEFAULT_INTERVAL = 100

/** 大小写、重音都不敏感；包含即可，不做全文分词。 */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

function sameText(haystack: string | undefined, needle: string): boolean {
  if (!haystack) {
    return false
  }
  const left = normalize(haystack)
  const right = normalize(needle)
  return left === right || left.includes(right)
}

function find(list: AgentComponent[], ref: string): AgentComponent | undefined {
  return (
    list.find((component) => component.ref === ref) ??
    list.find((component) => sameText(component.label, ref)) ??
    list.find((component) => sameText(component.row, ref))
  )
}

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) {
    return true
  }
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}

function showsText(component: AgentComponent, text: string): boolean {
  if (sameText(component.label, text) || sameText(component.row, text)) {
    return true
  }
  const lines = component.text
  if (Array.isArray(lines) && lines.some((line) => sameText(line, text))) {
    return true
  }
  const items = component.items
  return Boolean(
    Array.isArray(items) &&
      items.some((item) => sameText(item.label, text) || sameText(item.value, text)),
  )
}

type Outcome = { matched: boolean; component?: AgentComponent | null }

function evaluate(
  condition: WaitCondition,
  snapshot: AgentComponent[],
  changes: ObservedChange[],
  lastChangeAt: number,
  startedAt: number,
): Outcome {
  switch (condition.kind) {
    case "appear": {
      const component = find(snapshot, condition.ref)
      return { matched: Boolean(component) && component?.offPage !== true, component: component ?? null }
    }

    case "disappear": {
      const component = find(snapshot, condition.ref)
      return { matched: !component || component.offPage === true, component: component ?? null }
    }

    case "value": {
      const component = find(snapshot, condition.ref)
      if (!component) {
        return { matched: false, component: null }
      }
      const key = condition.key ?? "value"
      return { matched: sameValue(component[key], condition.equals), component }
    }

    case "action": {
      const component = find(snapshot, condition.ref)
      const actions = component?.actions
      return {
        matched: Array.isArray(actions) && actions.includes(condition.action),
        component: component ?? null,
      }
    }

    case "text": {
      const scope = condition.within
        ? snapshot.filter(
            (component) => component.ref === condition.within || sameText(component.label, condition.within as string),
          )
        : snapshot
      const hit = scope.find((component) => showsText(component, condition.text))
      return { matched: Boolean(hit), component: hit ?? null }
    }

    case "change": {
      const hit = changes.find(
        (change) =>
          (condition.ref === undefined ||
            change.ref === condition.ref ||
            sameText(change.label, condition.ref)) &&
          (condition.key === undefined || change.key === condition.key) &&
          (condition.source === undefined || change.source === condition.source),
      )
      return { matched: Boolean(hit), component: null }
    }

    case "quiet": {
      const now = Date.now()
      return { matched: now - lastChangeAt >= condition.ms && now - startedAt >= condition.ms, component: null }
    }
  }
}

function describe(condition: WaitCondition): string {
  switch (condition.kind) {
    case "appear":
      return `${condition.ref} 出现`
    case "disappear":
      return `${condition.ref} 消失`
    case "value":
      return `${condition.ref} 的值变为 ${JSON.stringify(condition.equals)}`
    case "text":
      return `文本「${condition.text}」出现`
    case "action":
      return `${condition.ref} 可用 ${condition.action}`
    case "change":
      return "指定的变更"
    case "quiet":
      return `页面安静 ${condition.ms}ms`
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * 把「轮询 snapshot」收成一句条件。
 *
 * 订阅在前，轮询在后：`change` / `quiet` 靠订阅，其余靠每 100ms 读一次 snapshot。
 * 到点抛 `timeout` 而不是返回 false —— agent 必须处理这件事，不能当成「没发生」继续跑。
 */
export function createWait(deps: WaitDeps) {
  return async function wait(condition: WaitCondition, options: WaitOptions = {}): Promise<WaitResult> {
    if (!deps.alive()) {
      throw new DriverError("disposed", "driver 已 dispose，不能再等待")
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT
    const intervalMs = Math.max(16, options.intervalMs ?? DEFAULT_INTERVAL)
    const startedAt = Date.now()
    let lastChangeAt = startedAt
    const changes: ObservedChange[] = []

    const stop = deps.subscribe((change) => {
      changes.push(change)
      lastChangeAt = Date.now()
      if (changes.length > 200) {
        changes.shift()
      }
    })

    try {
      for (;;) {
        if (!deps.alive()) {
          throw new DriverError("disposed", "driver 已 dispose，不能再等待")
        }
        if (options.signal?.aborted) {
          throw new DriverError("refused", `等待「${describe(condition)}」被调用方取消`)
        }

        const outcome = evaluate(condition, deps.snapshot(), changes, lastChangeAt, startedAt)
        if (outcome.matched) {
          return {
            condition,
            elapsedMs: Date.now() - startedAt,
            matched: outcome.component ?? null,
            state: deps.state(),
          }
        }

        const left = timeoutMs - (Date.now() - startedAt)
        if (left <= 0) {
          throw new DriverError("timeout", `等待「${describe(condition)}」超过 ${timeoutMs}ms`, {
            detail: { condition },
          })
        }
        await sleep(Math.min(intervalMs, left))
      }
    } finally {
      stop()
    }
  }
}
