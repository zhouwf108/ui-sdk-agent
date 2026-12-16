/**
 * 会话状态：一次对话一条。
 *
 * 这里有个 A2UI 特有的选择：**每轮新建 state 还是全程一份**。
 * - chat 型（每轮一张新界面）：每轮新 state，解析器自己建；
 * - canvas 型（界面跨轮保留、agent 回写已建 surface）：**一份 state 活整场**。
 *
 * 这个 playground 是 canvas 型：你提交表单后，模型输出的是 `updateDataModel` 指向
 * 上一轮那张 surface。若用新 state，`updateDataModel` 会被判"这个 surface 我没见过"。
 */
import { RendererState } from "@a2ui/agent"

const DEFAULT_TTL_MS = 30 * 60_000

export class Conversations {
  #sessions = new Map()
  #ttlMs

  constructor(options = {}) {
    this.#ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
  }

  /**
   * 取会话；catalog 集合变了就重建（旧 state 里的 surface 是用旧 catalog 建的）。
   *
   * @param {string} id
   * @param {import("@a2ui/agent").CatalogApi[]} catalogs
   */
  open(id, catalogs) {
    this.#sweep()
    const key = catalogKey(catalogs)
    const existing = this.#sessions.get(id)

    if (existing && existing.catalogKey === key) {
      existing.touchedAt = Date.now()
      return existing
    }

    const session = {
      id,
      catalogKey: key,
      state: new RendererState(catalogs),
      history: [],
      surfaces: new Map(),
      sequence: existing?.sequence ?? 0,
      touchedAt: Date.now(),
      reset: Boolean(existing),
    }
    this.#sessions.set(id, session)
    return session
  }

  drop(id) {
    this.#sessions.delete(id)
  }

  get size() {
    return this.#sessions.size
  }

  #sweep() {
    const deadline = Date.now() - this.#ttlMs
    for (const [id, session] of this.#sessions) {
      if (session.touchedAt < deadline) this.#sessions.delete(id)
    }
  }
}

function catalogKey(catalogs) {
  return catalogs.map((catalog) => catalog.id).join("|")
}

/**
 * 这一轮之后，界面上有哪些 surface。
 *
 * 直接读 state 也行，但自己记一份更省事、也更好读：解析器只告诉我们"发了哪些消息"，
 * 而模型需要的是"现在有什么"。
 */
export function noteSurfaces(session, messages) {
  for (const message of messages) {
    const created = message?.createSurface
    if (created) {
      session.surfaces.set(created.surfaceId, {
        catalogId: created.catalogId,
        root: created.components?.[0]?.component,
        components: created.components?.length ?? 0,
      })
      continue
    }
    const deleted = message?.deleteSurface
    if (deleted) session.surfaces.delete(deleted.surfaceId)
  }
}

/** 塞进 prompt 的"当前界面"清单：让模型知道该更新哪张，而不是又建一张。 */
export function surfaceInventory(session) {
  if (session.surfaces.size === 0) return "（当前没有界面）"
  const lines = []
  for (const [id, info] of session.surfaces) {
    lines.push(`- surfaceId=${id} · catalogId=${info.catalogId} · 根组件=${info.root} · ${info.components} 个组件`)
  }
  return lines.join("\n")
}
