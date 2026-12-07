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

/**
 * 「有个人在旁边」的计数器（包内实现：计数、异常归零）。
 *
 * 面板里的命令是本人敲的，再弹一次确认属于重复询问；而 MCP、WebSocket 桥、
 * 浏览器内置 agent 都是无人值守的调用方，必须过确认。用计数而不是布尔，
 * 因为 act 期间可能有别的调用方嵌套，恢复时不能把别人的状态抹掉。
 */
export const humanScope = createHumanScope()

/**
 * 逐组件高亮：包负责描边、角标、层级与淡出，这里只补它唯一不知道的东西。
 *
 * `elementOf` 是 core 的 registry，入口挂在 `@ui-sdk/vue/observe` 上；把这行
 * 搬进驱动包就等于让包依赖 Vue，React / 原生页面就没法复用了。
 *
 * 不用自己 try/catch：`mark()` 已经把 `resolve` 的异常当成「找不到」并返回 false
 * （包内 highlight.test.ts 覆盖了这一条）。
 */
export const highlight = createHighlight({
  resolve: (target) => elementOf(target.ref),
})

/**
 * 整屏呼吸轮廓 + 角标：只读 driver 的状态，不参与任何决策。
 *
 * 视觉层不显式 mount：第一次进入 busy 时自己建节点，
 * 测试里没真正操作页面就不会凭空多出一层 DOM。
 */
const frames = createAffordances()

/**
 * 造一个接了本应用策略的 driver。
 *
 * 导出成工厂是为了让测试也能用同一套策略（面板命令放行、无人值守要确认），
 * 又不会跟应用里的单例共享确认队列。
 *
 * - policy：带 `data-agent-confirm` 且不是人自己发的步骤要人点头。控制台、MCP、
 *   桥、WebMCP 都汇到这一个出口，所以不存在「换个入口就绕过确认」。
 * - presence：页面上真有人能回答吗？确认框没挂载、标签页在后台时直接
 *   `needs-person`，不占满 5 分钟。
 * - onStep：开发期把每一步打到控制台；观察者抛错不会改变裁决。
 * - allow：每一步之前先把目标组件点亮。core 的 allow 是 await 的，
 *   所以人真的看得见再放行。
 * - confirm：走页面里的组件（AgentConfirmHost），不是 window.confirm——后者会
 *   把 JS 线程整个卡住，动画、订阅、桥的心跳全停。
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
      // 先亮，再改：mark() 等一帧 + dwell 才返回，人看到的一定是「先亮，后变」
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

  // 视觉层绑定在这里，不在模块顶层：拿到的是「正被使用的这个 driver」。
  // 高亮只认 `source: "agent"` 的变更——人自己动的组件不该把指示提前关掉。
  highlight.follow(driver.agent)
  frames.follow(driver)

  return driver
}

/** 应用里的单例：所有入口（控制台、面板、桥、MCP、WebMCP）共用它。 */
export const driver = createAppDriver()

/** 对外只暴露 agent 面：snapshot / query / act / subscribe / tools。 */
export const agent = driver.agent
