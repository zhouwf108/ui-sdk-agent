/**
 * 运行记录：所有场景共用的一条时间线。
 *
 * 这是"试验台"和"demo"的区别所在。每个 demo 各写一套日志，最后谁也不知道一次点击
 * 到底发了几次请求、prompt 多大、模型是谁。这里只要求一件事：**任何出站/入站都往这写一条**。
 *
 * 只保留最近 100 条：这是个调试面板，不是审计日志。
 */
import { reactive } from "vue"

export type TraceKind = "chat" | "action" | "agent-function" | "capability" | "note"
export type TraceStatus = "running" | "ok" | "error"

export interface TraceEntry {
  id: number
  at: number
  kind: TraceKind
  label: string
  status: TraceStatus
  durationMs?: number
  /** 一行摘要，面板上直接显示。 */
  summary: string
  /** 原始出入参，展开才看。 */
  payload?: unknown
}

const LIMIT = 100
let sequence = 0

export const trace = reactive<TraceEntry[]>([])

export function traceStart(kind: TraceKind, label: string, summary: string, payload?: unknown): TraceEntry {
  const entry: TraceEntry = {
    id: ++sequence,
    at: Date.now(),
    kind,
    label,
    status: "running",
    summary,
    ...(payload === undefined ? {} : { payload }),
  }
  trace.unshift(entry)
  if (trace.length > LIMIT) trace.splice(LIMIT)
  return entry
}

export function traceFinish(entry: TraceEntry, status: TraceStatus, summary?: string, payload?: unknown): void {
  entry.status = status
  entry.durationMs = Date.now() - entry.at
  if (summary !== undefined) entry.summary = summary
  if (payload !== undefined) entry.payload = payload
}

export function traceClear(): void {
  trace.length = 0
}
