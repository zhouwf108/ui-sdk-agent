import type { AgentAction } from "@ui-sdk/vue/agent"
import { elementOf } from "@ui-sdk/vue/observe"

/**
 * 「agent 正要动这里」的可视提示。
 *
 * 为什么放在 allow 里：core 的 `act` 每执行一步之前都会 `await allow(step)`，
 * 控制台、面板、WebSocket 桥、WebMCP 四条通道全都走 `allowStep`，所以在那里
 * 点亮就是「只有一处，所有入口都看得到」，不会出现某个入口偷偷改页面。
 *
 * 为什么改完会消失：`agent.subscribe` 会报 `source: "agent"` 的变更，收到就把
 * 在途的高亮淡出；步骤没产生变更（失败、只做校验）时由 3 秒兜底定时器收掉。
 *
 * 只动 `outline` / `box-shadow`（外加一个 `position: fixed` 的角标），不参与布局，
 * 不会把界面挤动。颜色是 `--agent-highlight`，可以在 style.css 里改。
 */

type StepLike = Pick<AgentAction, "ref" | "label" | "component" | "action">

type Mark = {
  el: HTMLElement
  chip: HTMLDivElement | null
  timer: ReturnType<typeof setTimeout>
}

/** 让 agent 的下一步「等得及被看见」：至少这么久的停留。 */
const DWELL = 180

/** 没有等到变更时的高亮寿命，防止失败/取消的步骤在页面上留一块疤。 */
const WATCHDOG = 3000

/** 改完之后淡出的时长，和 style.css 里的 agent-target-fade 对齐。 */
const FADE = 700

const VERBS: Record<string, string> = {
  setValue: "设置",
  setChecked: "勾选",
  press: "点击",
  open: "展开",
  close: "收起",
  expect: "核对",
  add: "添加",
  remove: "移除",
  focusCell: "定位",
  select: "选择",
}

const marks = new Map<string, Mark>()
const keys = new WeakMap<HTMLElement, string>()
let nextKey = 0
let ticker = 0

const canUseDom = typeof document !== "undefined"

function keyOf(el: HTMLElement): string {
  let key = keys.get(el)
  if (!key) {
    key = `mark-${++nextKey}`
    keys.set(el, key)
  }
  return key
}

function nextFrame(run: () => void) {
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => run())
  } else {
    setTimeout(run, 16)
  }
}

/**
 * 等浏览器真的画过一帧。两次 rAF 之间必定有一次绘制，所以高亮不会和
 * 「组件的值已经变了」挤在同一帧里出现。
 */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    nextFrame(() => nextFrame(() => resolve()))
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function chipTextOf(step: StepLike): string {
  const verb = VERBS[step.action] ?? step.action
  return `agent ${verb}「${step.label ?? step.component}」`
}

function place(el: HTMLElement, chip: HTMLDivElement) {
  const box = el.getBoundingClientRect()
  const width = chip.offsetWidth || 140
  const above = box.top > 36
  const left = Math.min(Math.max(8, box.left), Math.max(8, window.innerWidth - width - 8))
  chip.style.left = `${left}px`
  chip.style.top = `${above ? box.top - 6 : box.bottom + 6}px`
  chip.style.transform = above ? "translateY(-100%)" : "none"
}

/** 角标跟着元素走：滚动、开合弹层时都不会飘在原地。 */
function follow() {
  if (ticker || typeof requestAnimationFrame !== "function") {
    return
  }
  const tick = () => {
    ticker = 0
    let more = false
    for (const mark of marks.values()) {
      if (mark.chip && mark.el.isConnected) {
        place(mark.el, mark.chip)
        more = true
      }
    }
    if (more) {
      ticker = requestAnimationFrame(tick)
    }
  }
  ticker = requestAnimationFrame(tick)
}

function demote(key: string) {
  const mark = marks.get(key)
  if (!mark || mark.el.getAttribute("data-agent-target") !== "current") {
    return
  }
  mark.el.setAttribute("data-agent-target", "settled")
  if (mark.chip) {
    mark.chip.remove()
    mark.chip = null
  }
  clearTimeout(mark.timer)
  mark.timer = setTimeout(() => drop(key), FADE)
}

function drop(key: string) {
  const mark = marks.get(key)
  if (!mark) {
    return
  }
  clearTimeout(mark.timer)
  mark.el.removeAttribute("data-agent-target")
  mark.chip?.remove()
  marks.delete(key)
}

/** 点亮一个元素，并把它变成当前唯一的主角。 */
function show(key: string, el: HTMLElement, text: string) {
  for (const other of [...marks.keys()]) {
    demote(other)
  }

  try {
    // 元素在视口外时先带人过去，否则高亮画在看不见的地方
    el.scrollIntoView({ block: "nearest", inline: "nearest" })
  } catch {
    // jsdom 没实现 scrollIntoView；真实浏览器不会走到这里
  }

  const chip = document.createElement("div")
  chip.className = "agent-chip"
  chip.setAttribute("aria-hidden", "true")
  chip.textContent = text
  document.body.appendChild(chip)

  el.setAttribute("data-agent-target", "current")
  marks.set(key, { el, chip, timer: setTimeout(() => demote(key), WATCHDOG) })
  place(el, chip)
  follow()
}

/**
 * 直接在某个元素上标一下「agent 正在操作」，等它被画出来（再停留 dwell 毫秒）后返回。
 *
 * 返回的 Promise 由 allow 等待，所以调用方看到的顺序是：高亮先出现，改动后发生。
 */
export async function markTarget(
  el: HTMLElement,
  text: string,
  { dwell = DWELL }: { dwell?: number } = {},
): Promise<void> {
  if (!canUseDom || !el.isConnected) {
    return
  }
  show(keyOf(el), el, text)
  await afterPaint()
  if (dwell > 0) {
    await sleep(dwell)
  }
}

/**
 * agent 的改动落地了：把在途的高亮淡出。
 *
 * 不传 ref 表示「任何一个 agent 变更都算这一步结束」——步骤是串行执行的，这样
 * 「点创建 → 弹窗关掉」这种变更落在别的组件上时也能收干净。
 */
export function settle(ref?: string): void {
  if (ref && marks.has(ref)) {
    demote(ref)
    return
  }
  for (const key of [...marks.keys()]) {
    demote(key)
  }
}

/** 清掉全部标记（换路由时用，旧页面的元素已经没意义了）。 */
export function clearHighlights(): void {
  for (const key of [...marks.keys()]) {
    drop(key)
  }
}

/**
 * 按 step 找到组件并高亮。返回是否真的找到了元素：
 * 找不到（离页、已卸载）就别让 allow 白等一帧。
 */
export async function pointAt(step: StepLike): Promise<boolean> {
  if (!canUseDom) {
    return false
  }

  let el: HTMLElement | undefined
  try {
    el = elementOf(step.ref) as HTMLElement | undefined
  } catch {
    return false
  }
  if (!el || !el.isConnected) {
    return false
  }

  show(step.ref, el, chipTextOf(step))
  await afterPaint()
  await sleep(DWELL)
  return true
}
