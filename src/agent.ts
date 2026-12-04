import { createAgent, type AgentAction } from "@ui-sdk/vue/agent"
import {
  agentBusy,
  agentIdle,
  agentRunActive,
  agentRunEnd,
  agentRunStart,
  agentStep,
  agentWaiting,
} from "./lib/agent-frame"
import { pointAt, settle } from "./lib/agent-highlight"
import { askPerson } from "./lib/confirm-person"

/**
 * 「有个人在旁边」的记账器。
 *
 * 面板里的命令是本人敲的，再弹一次确认属于重复询问；而 MCP、WebSocket 桥、
 * 浏览器内置 agent 都是无人值守的调用方，必须过 allow。用计数而不是布尔，
 * 因为 act 期间可能有别的调用方嵌套，恢复时不能把别人的状态抹掉。
 */
let present = 0

/** 同一个 step 对象在一次 act 里只处理一次（见 allowStep 里的说明）。 */
const asked = new WeakSet<AgentAction>()

/** 在「人正在操作」的上下文里执行，期间的确认步骤直接放行。 */
export function withPersonPresent<T>(run: () => Promise<T>): Promise<T> {
  present += 1
  return run().finally(() => {
    present -= 1
  })
}

/**
 * 所有通道共用的审批策略：带 data-agent-confirm 的步骤要人点头。
 *
 * 这是整个应用里唯一一处权限判断——控制台、MCP、WebSocket 桥、浏览器 agent
 * 都从这里过，所以不会出现"换个入口就绕过确认"的情况。
 *
 * 确认走页面里的组件（AgentConfirmHost），不是 window.confirm：后者会把 JS
 * 线程整个卡住，动画、订阅、桥的心跳全停。core 的 allow 是 await 的，
 * 返回 Promise 它就挂着等，页面照常活着；等不到（默认 5 分钟）或调用方取消时
 * signal 会 abort，确认框自己关掉并算作拒绝。
 *
 * 它同时是「agent 正在动哪里」的唯一入口：core 每跑一步之前都会 await 它，
 * 先在这里把目标组件点亮、等一帧（人真的看得见），再放行。步骤产生的变更会
 * 由下面的 agent.subscribe 收掉高亮。详见 lib/agent-highlight.ts。
 */
export async function allowStep(
  step: AgentAction,
  { signal }: { signal?: AbortSignal } = {},
): Promise<boolean> {
  if (import.meta.env.DEV) {
    console.debug(`[agent] ${step.component} ${step.action}`, step.args, step.confirm ?? "")
  }

  // 页面进入「agent 在操作」状态：整屏柔光点亮，闲置一会儿自动收
  agentBusy()

  // core 会把 options.allow 和调用方传的 allow 依次问一遍；四条通道用的都是这个
  // 函数，同一 step 对象会被问两次。第二次直接放行，免得高亮和确认都来双份。
  if (asked.has(step)) {
    return true
  }
  asked.add(step)

  // 角标前进一格：一轮里的「第几步 / 共几步」
  agentStep()

  // 先让「要改这里」被看见，再让改动发生。找不到元素（离页、已卸载）就不等。
  await pointAt(step)

  if (!step.confirm || present > 0) {
    return true
  }

  // 要人点头了：组件光圈先收，整屏光不灭——换成琥珀色的「等待你确认」继续呼吸，
  // 让人隔着遮罩也知道自己该动了
  settle()
  agentWaiting()

  const ok = await askPerson(
    {
      sentence: step.confirm,
      component: step.label ?? step.component,
      action: step.action,
    },
    signal,
  )

  if (ok) {
    // 人答应了，agent 继续干：换回正常色
    agentBusy()
  } else {
    // 拒绝、取消、超时：这一步不会发生，这一轮也到此为止
    settle(step.ref)
    agentIdle()
  }
  return ok
}

/**
 * ui-sdk 的 agent 桥：让 agent 读取页面结构（snapshot / query）并调用组件动作（act）。
 *
 * 桥本身不产生任何 UI，创建一次即可；它会把已经挂载和后续挂载的 ui-sdk 组件都登记进来。
 */
const core = createAgent({ allow: allowStep })

/**
 * 对外只暴露这个包装过的 agent：`act` 前后夹住一轮的明确开始与结束。
 *
 * 包在这一层而不是各个入口，是因为所有通道最终都落到同一个 `agent.act`——
 * 控制台的 `window.agent`、DEV 面板、WebMCP 注册的工具、WebSocket 桥的 HTTP 请求。
 * 于是「开始 / 结束」只写一次，谁也不能漏掉收尾。
 */
async function actInRun(
  input: Parameters<typeof core.act>[0],
  options?: Parameters<typeof core.act>[1],
) {
  agentRunStart(input?.steps?.length ?? 0)
  try {
    return await core.act(input, options)
  } finally {
    agentRunEnd()
  }
}

export const agent: typeof core = { ...core, act: actInRun }

/**
 * 改动落地，高亮退场。
 *
 * 只认 `source: "agent"`：人自己动的组件不该把 agent 的指示提前关掉。步骤是串行的，
 * 所以任何一个 agent 变更都足以说明「刚才那一步已经发生」，不按 ref 逐个匹配——
 * 像「点创建 → 弹窗关闭」这种，变更落在弹窗上而不是按钮上。
 *
 * 顺带续期整屏光：一步慢（比如保存）时它不会提前熄掉。轮次已经结束时来的变更
 * 就把灯关了，别再把它点亮一下。
 */
agent.subscribe((change) => {
  if (change.source === "agent") {
    settle()
    if (agentRunActive()) {
      agentBusy()
    }
  }
})
