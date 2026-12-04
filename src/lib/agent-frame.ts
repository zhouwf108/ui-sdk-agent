/**
 * 「这个页面正由 agent 操作」的整屏提示：贴着视口的一圈呼吸边框 + 右上角的角标。
 *
 * 什么时候亮、什么时候灭，有明确的一对动作：
 * - `agentRunStart()` / `agentRunEnd()` 包住一次 `agent.act()` 调用，一轮操作
 *   就这样有了开端和收尾。结束时立刻收，不用等「看起来没动静了」。
 * - 期间 `allowStep` 每放行一步调 `agentStep()`，角标顺带标出「2/3」。
 * - `agentBusy()` 仍然在每一步、每次变更时续期：它负责点亮和呼吸，也是
 *   没有经过 act 的零散动作（比如直接调组件方法）的兜底。
 * - 闲置 `IDLE` 只当兜底用：轮次还在进行时，闲置计时器不会把光收掉，
 *   所以 agent 在两步之间想上两秒，画面也不会闪一下。
 * - 需要人操作时**不灭，换色**。`allowStep` 在弹确认之前调 `agentWaiting()`，
 *   光变成琥珀色的「等待你确认」并继续呼吸；人答复后按结果换回原色或收掉。
 * - 换路由、被拒绝的步骤，由调用方显式收。
 *
 * 为什么要 `MIN_ON`：一次三两步的操作原本不到 1 秒就结束，人一眨眼就错过，
 * 看起来像「根本没有」。现在亮起来至少维持这么久，短操作也看得见；`agentRunEnd()`
 * 也遵守这个下限，不会在 200ms 的操作上「闪一下就没了」。
 *
 * 元素是 `position: fixed; inset: 0; pointer-events: none` 的一层柔光，
 * 不挡点击、不进无障碍树，也不参与布局。颜色是 `--agent-highlight`，
 * 等待人确认时切换成 `--agent-wait`。
 */

/** 最后一步之后多久算「操作结束」。 */
const IDLE = 1000

/** 一旦亮起，至少亮这么久——短操作也得让人看见。 */
const MIN_ON = 1500

let frame: HTMLDivElement | null = null
let badge: HTMLSpanElement | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let shownAt = 0

/** 正在进行的 act 调用数。一次调用就是一轮，嵌套/并发时用计数而不是布尔。 */
let runs = 0

/** 这一轮的步数：总数来自 `steps.length`，没有就给 0（不显示进度）。 */
let stepTotal = 0
let stepNo = 0

/**
 * 更外层的「任务」：一次用户请求可能包含好几次 `act`，中间还有换页和思考。
 * 任务开着时，`act` 结束只是回到「操作中」，灯不灭。
 */
let tasks = 0
let taskTimer: ReturnType<typeof setTimeout> | undefined
/** 这次任务在做什么——会直接写在角标上，让 agent 有个向人说明的机会。 */
let taskLabel = ""
let taskSince = 0

/** 任务开着却一直没动静多久算结束——防调用方忘了发 end，把灯永久留在页面上。 */
const TASK_IDLE = 120_000

type FrameState = "on" | "waiting" | "off"

const BADGE_TEXT: Record<FrameState, string> = {
  on: "agent 正在操作此页面",
  waiting: "等待你确认",
  off: "agent 正在操作此页面",
}

/** 角标文案：等待态压过一切；任务有 label 就先说人话，再附上「第几步」。 */
function badgeText(state: FrameState): string {
  if (state === "waiting") {
    return BADGE_TEXT.waiting
  }
  const progress = stepTotal > 0 && stepNo > 0 ? ` · ${stepNo}/${stepTotal}` : ""
  if (tasks > 0 && taskLabel) {
    return `agent：${taskLabel}${progress}`
  }
  return `${BADGE_TEXT.on}${progress}`
}

/** 状态只在这里改，颜色（CSS）和角标文案才不会对不上。 */
function setState(el: HTMLDivElement, state: FrameState) {
  el.dataset.state = state
  if (badge?.isConnected) {
    badge.textContent = badgeText(state)
  }
}

type PopoverEl = HTMLElement & {
  showPopover?: () => void
  hidePopover?: () => void
}

/**
 * 把发光层顶到浏览器顶层（top layer）的最上面。
 *
 * ui-sdk 的弹层（对话框、下拉、toast）都用 `popover="manual"` + `showPopover()`
 * 进了顶层，普通 z-index 压不过它们；而顶层内部按「入层先后」排序，新开的弹层
 * 一定盖在旧元素上面。所以每动一下就把自己重新入层一次，谁也别想盖住这圈光。
 */
function raiseToTop(el: PopoverEl) {
  if (typeof el.showPopover !== "function" || typeof el.hidePopover !== "function") {
    return
  }
  try {
    if (el.matches(":popover-open")) {
      el.hidePopover()
    }
    el.showPopover()
  } catch {
    // 引擎不支持、或者正处在不可入层的状态：跳过就好，不值得打断操作
  }
}

/** 是否已经挂上「新弹层进顶层」的监听。 */
let watching = false

/**
 * 一有弹层进顶层，就把自己重新排到它上面。
 *
 * 光靠 `agentBusy()` 里的 raise 不够：对话框和它的 Backdrop 是在按完按钮之后
 * 才各自 `showPopover()` 的，那时我们已经抬过了，于是它们盖在光上面——遮罩一铺，
 * 边缘的呼吸就被压暗；而 agent 分析下一步可能要好几秒，这期间一直是被盖住的。
 *
 * 弹层开合会在元素上派发 `toggle`（不冒泡），所以在 document 上按捕获阶段听，
 * 等一帧再抬：这样遮罩、对话框即使先后入层，最后一次抬的也是我们。
 */
function watchTopLayer() {
  if (watching || typeof document === "undefined") {
    return
  }
  watching = true
  document.addEventListener(
    "toggle",
    (event) => {
      // 自己 raiseToTop 时的 hide/show 也会派发 toggle，别自己抬自己玩
      if (event.target === frame) {
        return
      }
      const state = (event as ToggleEvent).newState
      if (state && state !== "open") {
        return
      }
      if (!frame?.isConnected) {
        return
      }
      // 等这一轮插入结束：遮罩和对话框往往是一前一后进顶层的
      requestAnimationFrame(() => {
        if (frame?.isConnected) {
          raiseToTop(frame)
        }
      })
    },
    true,
  )
}

function ensure(): HTMLDivElement | null {
  if (typeof document === "undefined") {
    return null
  }
  if (frame?.isConnected) {
    return frame
  }
  frame = document.createElement("div")
  frame.className = "agent-frame"
  // 纯视觉提示：不念给屏幕阅读器，也不该被当成内容
  frame.setAttribute("aria-hidden", "true")
  frame.dataset.state = "off"
  // 和无障碍无关，只为了能盖在弹层遮罩上面
  frame.setAttribute("popover", "manual")

  // 发光轮廓单独一层：呼吸改的是这一层的透明度，开合的淡入淡出在父层上，互不打架
  const glow = document.createElement("span")
  glow.className = "agent-frame-glow"
  frame.appendChild(glow)

  const badgeEl = document.createElement("span")
  badgeEl.className = "agent-frame-badge"
  badgeEl.textContent = BADGE_TEXT.on
  frame.appendChild(badgeEl)
  badge = badgeEl

  document.body.appendChild(frame)
  // 一进 DOM 就入顶层：之后哪怕页面上什么都不动，它也已经在最上面了
  raiseToTop(frame)
  // 之后每一次有弹层进顶层，都要重新排到它上面
  watchTopLayer()
  return frame
}

/** agent 动了一下：点亮发光，并把「闲置计时」往后推。 */
export function agentBusy(): void {
  const el = ensure()
  if (!el) {
    return
  }
  if (el.dataset.state !== "on") {
    shownAt = Date.now()
  }
  setState(el, "on")
  // 上一步可能刚开了个弹层（它也进了顶层），把自己重新抬到最上面
  raiseToTop(el)
  // 任务里的动作也算「还没结束」，续一次寿命
  touchTask()
  clearTimeout(timer)
  // 刚亮起来的那一小会儿，等满最短显示时间再谈闲置；轮次/任务没结束时不收
  timer = setTimeout(() => {
    if (runs === 0 && tasks === 0) {
      agentIdle()
    }
  }, Math.max(IDLE, MIN_ON - (Date.now() - shownAt)))
}

/**
 * 一轮操作开始：`act()` 进来的第一件事。
 *
 * 起点是明确的——不是等第一步的 `allow` 才发现「哦有人在操作」。
 * `total` 是这一轮的步数，用来在角标上写进度；拿不到就传 0。
 */
export function agentRunStart(total = 0): void {
  runs += 1
  if (runs === 1) {
    stepTotal = total > 0 ? total : 0
    stepNo = 0
  }
  agentBusy()
}

/** 放过了一步：角标走到「2/3」。轮次外调用无意义，直接忽略。 */
export function agentStep(): void {
  if (runs === 0) {
    return
  }
  stepNo += 1
  // 等待确认时角标说的是「等待你确认」，进度让位给人该做的事
  if (frame?.isConnected && frame.dataset.state !== "waiting") {
    setState(frame, "on")
  }
}

/** 这一轮是否还在进行。`agent.subscribe` 用它判断变更要不要续期。 */
export function agentRunActive(): boolean {
  return runs > 0
}

/**
 * 收尾：能收就收，不能收就等 `MIN_ON` 满了再收。
 * 正在等人确认、还有轮次、或者任务还开着，都不收。
 */
function closeWhenAllowed(): void {
  if (!frame?.isConnected || frame.dataset.state === "waiting") {
    return
  }
  const left = MIN_ON - (Date.now() - shownAt)
  if (left > 0) {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (runs === 0 && tasks === 0) {
        agentIdle()
      }
    }, left)
    return
  }
  agentIdle()
}

/**
 * 一轮操作结束：`act()` 的 `finally`。
 *
 * 收尾是明确的，不再靠「闲置 1 秒」猜。唯一的让步是 `MIN_ON`：200ms 就跑完的
 * 单步操作也至少亮满 1.5s，否则人只会看到闪一下。
 * 正在等人确认时不收——那是另一条线（见 `agentWaiting`）。
 */
export function agentRunEnd(): void {
  if (runs > 0) {
    runs -= 1
  }
  if (runs > 0) {
    return
  }
  // 任务还开着：这一轮只是「这一段做完了」，灯留着，进度清零等下一轮
  if (tasks > 0) {
    stepTotal = 0
    stepNo = 0
    if (frame?.isConnected && frame.dataset.state !== "waiting") {
      setState(frame, "on")
    }
    return
  }
  closeWhenAllowed()
}

/**
 * 一个任务开始：一次用户请求里往往有好几次 `act`（换页、开弹窗、填表、提交），
 * 中间还有 agent 思考的空档。任务开着的时候，每次 `act` 结束只是角标退回
 * 「操作中」，灯不灭——人看到的是一整段，而不是闪好几下的碎块。
 *
 * 任务可以嵌套，也可以和 `act` 交错；只有最后一个任务结束时才收。
 */
export function agentTaskStart(label = ""): void {
  if (tasks === 0) {
    // 最外层任务才记 label 和起点：嵌套里的说明不覆盖外面那句
    taskLabel = label.trim()
    taskSince = Date.now()
  }
  tasks += 1
  touchTask()
  agentBusy()
}

/** 一个任务结束：最后一次调用收灯（仍然遵守 `MIN_ON`，也仍然让位给确认）。 */
export function agentTaskEnd(): void {
  if (tasks > 0) {
    tasks -= 1
  }
  if (tasks > 0) {
    return
  }
  // 任务没了，label 也跟着清掉，别留在下一次操作上
  taskLabel = ""
  taskSince = 0
  clearTimeout(taskTimer)
  taskTimer = undefined
  // 还有 act 在跑：交给 agentRunEnd
  if (runs > 0) {
    return
  }
  closeWhenAllowed()
}

/**
 * 任务当前状态，给调用方（和 agent 自己）核对用。
 *
 * `since` 是任务已经开了多少秒——忘记 end 时，一眼就能看出“这两个小时的灯是哪来的”。
 */
export function agentTaskStatus(): {
  open: boolean
  label: string
  depth: number
  since: number
} {
  return {
    open: tasks > 0,
    label: taskLabel,
    depth: tasks,
    since: tasks > 0 ? Math.round((Date.now() - taskSince) / 1000) : 0,
  }
}

/** 任务是否还开着。 */
export function agentTaskActive(): boolean {
  return tasks > 0
}

/** 任务里的每次动作都续一次寿命，免得调用方忘了 end 就永远亮着。 */
function touchTask(): void {
  if (tasks === 0) {
    return
  }
  clearTimeout(taskTimer)
  taskTimer = setTimeout(() => {
    tasks = 0
    if (runs === 0) {
      agentIdle()
    }
  }, TASK_IDLE)
}

/**
 * 轮到人做决定了：光不灭，换成警示色的「等待」状态继续呼吸。
 *
 * 这里不设闲置计时——agent 正卡在这一步等人，页面本来就不该「自己安静下来」。
 * 人一答应，调用方接着 `agentBusy()` 换回正常色；拒绝、超时、取消则 `agentIdle()`。
 */
export function agentWaiting(): void {
  const el = ensure()
  if (!el) {
    return
  }
  clearTimeout(timer)
  timer = undefined
  setState(el, "waiting")
  raiseToTop(el)
}

/** 收掉整屏光：这一轮操作真的结束了（或被拒绝/取消）。 */
export function agentIdle(): void {
  // 这一轮或这个任务还没完就别收：换路由、表单关闭之类「顺手」的收灯请求会把它掐断，
  // 光一闪再亮，看着像两次操作。真正的收尾交给 agentRunEnd / agentTaskEnd。
  if (runs > 0 || tasks > 0) {
    return
  }
  clearTimeout(timer)
  timer = undefined
  if (frame?.isConnected) {
    setState(frame, "off")
  }
}

/**
 * 再抬一次顶层。
 *
 * 确认框是原生 `<dialog>` + `showModal()`，它入层比我们晚，会盖住这圈光。
 * 所以 AgentConfirmHost 把它打开之后要回来叫一声，让光重新排到最上面。
 */
export function raiseAgentFrame(): void {
  if (frame?.isConnected) {
    raiseToTop(frame)
  }
}

/** 测试用：当前状态。 */
export function agentFrameState(): "on" | "waiting" | "off" | "absent" {
  if (!frame?.isConnected) {
    return "absent"
  }
  const state = frame.dataset.state
  return state === "on" || state === "waiting" ? state : "off"
}
