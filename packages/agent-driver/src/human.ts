import type { HumanScope } from "./types"

/**
 * 「有个人在旁边」的计数器，与 UI 框架无关。
 *
 * 规则只有两条，但都踩过：
 * - **计数而不是布尔**：act 期间可能有别的调用方嵌套，恢复时不能把别人的状态抹掉；
 * - **异常也要归零**：同步抛错、Promise 拒绝都必须减回去，否则 `active` 会永久为真，
 *   之后所有人都绕过确认。
 */
export function createHumanScope(): HumanScope {
  let depth = 0

  return {
    get active() {
      return depth > 0
    },

    run<T>(body: () => Promise<T>): Promise<T> {
      depth += 1
      try {
        return body().finally(() => {
          depth -= 1
        })
      } catch (error) {
        depth -= 1
        throw error
      }
    },
  }
}
