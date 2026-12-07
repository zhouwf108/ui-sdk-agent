import {
  createDriver,
  createHumanScope,
  type DriverOptions,
  type LocalDriver,
} from "@ui-sdk-agent/driver"
import { createAffordances } from "@ui-sdk-agent/driver/affordances"
import { createHighlight } from "@ui-sdk-agent/driver/highlight"
import { elementOf } from "@ui-sdk/vue/observe"
import { confirm } from "./confirm"

/** 面板里是本人敲的命令，不该再确认；MCP、桥、浏览器 agent 仍要过 confirm。 */
export const humanScope = createHumanScope()

/** ref → 元素只能由宿主提供（包不能依赖 Vue）；`mark()` 已把 resolver 异常当成找不到。 */
export const highlight = createHighlight({
  resolve: (target) => elementOf(target.ref),
})

/** 不显式 mount：首次进入 busy 才建节点，没操作过就不会多出一层 DOM。 */
const frames = createAffordances()

/**
 * 导出成工厂：测试能用同一套策略，又不会跟应用单例共享确认队列。
 *
 * presence 为假（确认框没挂、标签页在后台）直接 `needs-person`，不空等超时；
 * 确认走页面组件而不是 `window.confirm`——后者会卡住整个 JS 线程，
 * 动画、订阅、桥心跳全停。
 */
export function createAppDriver(overrides: DriverOptions = {}): LocalDriver {
  const driver = createDriver({
    name: "ui-sdk 示例页",
    policy: (step) => (step.confirm && !humanScope.active ? "confirm" : "allow"),
    presence: () => confirm.ready && document.visibilityState !== "hidden",
    onStep: (step) => {
      if (import.meta.env.DEV) {
        console.debug(`[agent] ${step.component} ${step.action}`, step.args, step.confirm ?? "")
      }
    },
    allow: async (step) => {
      // 先亮再改：mark() 会等一帧 + dwell，人看到的是「先亮后变」
      await highlight.mark(step)
      return true
    },
    confirm: (request) =>
      confirm.ask(
        {
          sentence: request.sentence,
          component: request.label ?? request.component,
          action: request.action,
        },
        request.signal,
      ),
    ...overrides,
  })

  // 绑在工厂里而不是模块顶层：跟随的必须是实际在用的这个 driver。
  highlight.follow(driver.agent)
  frames.follow(driver)

  return driver
}

/** 所有入口共用的单例。 */
export const driver = createAppDriver()

/** 页面组件只拿这个 agent 面。 */
export const agent = driver.agent
