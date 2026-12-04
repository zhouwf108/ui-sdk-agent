import type { DriverState, StateListener } from "./types"

export interface StateStore {
  get(): DriverState
  /** 合并一层状态；内容没变时不递增 revision，也不通知。 */
  patch(next: Partial<DriverState>): void
  subscribe(listener: StateListener): () => void
}

const INITIAL: DriverState = {
  phase: "idle",
  task: null,
  depth: 0,
  run: null,
  waiting: null,
  revision: 0,
}

/** 引用相等就够了：调用方只在真的变化时传入新对象。 */
function unchanged(a: DriverState, b: DriverState): boolean {
  return (
    a.phase === b.phase &&
    a.task === b.task &&
    a.depth === b.depth &&
    a.run === b.run &&
    a.waiting === b.waiting
  )
}

/**
 * 订阅者的异常不能回头打断 agent 的操作 —— 画个角标失败，不该让一次点击失败。
 * 所以这里吞掉异常；调试时靠订阅者自己打印。
 */
function fire(listener: StateListener, state: DriverState): void {
  try {
    listener(state)
  } catch {
    // 故意静默
  }
}

export function createState(notify?: StateListener): StateStore {
  let state: DriverState = INITIAL
  const listeners = new Set<StateListener>()

  return {
    get() {
      return state
    },

    patch(next) {
      const merged: DriverState = { ...state, ...next, revision: state.revision + 1 }
      if (unchanged(state, merged)) {
        return
      }
      state = merged
      if (notify) {
        fire(notify, state)
      }
      for (const listener of listeners) {
        fire(listener, state)
      }
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
