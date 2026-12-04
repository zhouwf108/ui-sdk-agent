import type { LocalDriver, ObservedChange, PageGateway } from "./types"

/**
 * 把页面内的 driver 适配成跨进程那套异步接口。
 *
 * 唯一的实质工作是维护一份变更记录：桥和 MCP 都靠 `observe` 做增量轮询，
 * 而 core 的 `subscribe` 是「从订阅那刻起」的推送，没有回放。
 */
export function localGateway(driver: LocalDriver): PageGateway {
  const log: ObservedChange[] = []
  const stop = driver.agent.subscribe((change) => {
    log.push(change)
    if (log.length > 200) {
      log.shift()
    }
  })

  return {
    snapshot: async () => driver.agent.snapshot(),
    query: (input) => driver.agent.query(input),
    act: (input, options) => driver.agent.act(input, options),

    observe: async (read = {}) => {
      const changes = [...log]
      if (read.clear) {
        log.length = 0
      }
      return changes
    },

    wait: (condition, options) => driver.wait(condition, options),

    task: async (op, label) => {
      if (op === "begin") {
        driver.task.begin(label)
      } else if (op === "end") {
        driver.task.end()
      }
      return driver.task.status()
    },

    state: () => driver.state,

    close: () => {
      stop()
    },
  }
}
