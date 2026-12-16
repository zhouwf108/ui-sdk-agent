/**
 * 模型列表：从服务端 `/api/health` 拿，前端只负责选。
 *
 * 为什么不在前端写死：模型是部署侧的事（换供应商、换额度都在这边）。
 * 服务端没配 key 时这里只有 `scripted` 一项，界面上会明确显示"脚本模型"。
 */
import { ref } from "vue"

export interface HealthInfo {
  ok: boolean
  protocolVersion: string
  model: { kind: string; models: string[]; defaultModel: string; endpoint?: string }
  catalogs: { id: string; builtin: boolean; components: number; names: string[] }[]
  sessions: number
}

export const health = ref<HealthInfo | null>(null)
export const models = ref<string[]>([])
export const selectedModel = ref("")
export const healthError = ref("")

export async function loadHealth(): Promise<void> {
  try {
    const response = await fetch("/api/health")
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = (await response.json()) as HealthInfo
    health.value = data
    models.value = data.model.models
    if (!selectedModel.value || !data.model.models.includes(selectedModel.value)) {
      selectedModel.value = data.model.defaultModel
    }
    healthError.value = ""
  } catch (error) {
    healthError.value = error instanceof Error ? error.message : String(error)
  }
}
