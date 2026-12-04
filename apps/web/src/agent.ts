import { createDriver, type DriverOptions, type LocalDriver } from "@ui-sdk-agent/driver"
import { createAffordances } from "@ui-sdk-agent/driver/affordances"
import { pointAt, settle } from "./lib/agent-highlight"
import { askPerson, canAskPerson } from "./lib/confirm-person"

/**
 * 「有个人在旁边」的记账器。
 *
 * 面板里的命令是本人敲的，再弹一次确认属于重复询问；而 MCP、WebSocket 桥、
 * 浏览器内置 agent 都是无人值守的调用方，必须过确认。用计数而不是布尔，
 * 因为 act 期间可能有别的调用方嵌套，恢复时不能把别人的状态抹掉。
 */
let present = 0

/** 在「人正在操作」的上下文里执行，期间的确认步骤直接放行。 */
export function withPersonPresent<T>(run: () => Promise<T>): Promise<T> {
  present += 1
  return run().finally(() => {
    present -= 1
  })
}

/**
 * 造一个接了本应用策略的 driver。
 *
 * 导出成工厂是为了让测试也能用同一套策略（面板命令放行、无人值守要确认），
 * 又不会跟应用里的单例共享确认队列。
 *
 * - policy：带 `data-agent-confirm` 的步骤要人点头。控制台、MCP、桥、WebMCP
 *   都汇到这一个出口，所以不存在「换个入口就绕过确认」。
 * - presence：页面上真有人能回答吗？确认框没挂载、标签页在后台时直接
 *   `needs-person`，不占满 5 分钟。
 * - allow：每一步之前先把目标组件点亮。core 的 allow 是 await 的，
 *   所以人真的看得见再放行；高亮由 agent.subscribe 收掉。
 * - confirm：走页面里的组件（AgentConfirmHost），不是 window.confirm——后者会
 *   把 JS 线程整个卡住，动画、订阅、桥的心跳全停。
 */
export function createAppDriver(overrides: DriverOptions = {}): LocalDriver {
  const driver = createDriver({
    name: "ui-sdk 示例页",
    policy: (step) => (step.confirm && present === 0 ? "confirm" : "allow"),
    presence: () => canAskPerson() && document.visibilityState !== "hidden",
    allow: async (step) => {
      if (import.meta.env.DEV) {
        console.debug(`[agent] ${step.component} ${step.action}`, step.args, step.confirm ?? "")
      }
      await pointAt(step)
      return true
    },
    confirm: (request) =>
      askPerson(
        {
          sentence: request.sentence,
          component: request.label ?? request.component,
          action: request.action,
        },
        request.signal,
      ),
    ...overrides,
  })

  /**
   * 改动落地，高亮退场。
   *
   * 只认 `source: "agent"`：人自己动的组件不该把 agent 的指示提前关掉。步骤是串行的，
   * 所以任何一个 agent 变更都足以说明「刚才那一步已经发生」，不按 ref 逐个匹配——
   * 像「点创建 → 弹窗关闭」这种，变更落在弹窗上而不是按钮上。
   */
  driver.agent.subscribe((change) => {
    if (change.source === "agent") {
      settle()
    }
  })

  return driver
}

/** 应用里的单例：所有入口（控制台、面板、桥、MCP、WebMCP）共用它。 */
export const driver = createAppDriver()

/** 对外只暴露 agent 面：snapshot / query / act / subscribe / tools。 */
export const agent = driver.agent

/**
 * 整屏呼吸轮廓 + 角标：只读 driver 的状态，不参与任何决策。
 *
 * 视觉层不在这里显式 mount：第一次进入 busy 时自己建节点，
 * 测试里没真正操作页面就不会凭空多出一层 DOM。
 */
const frames = createAffordances()
frames.follow(driver)

/** 原生 `<dialog>.showModal()` 会盖住轮廓，确认框打开后回来叫一声。 */
export function raiseFrame(): void {
  frames.raise()
}
