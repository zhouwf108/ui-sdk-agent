import type {
  ChangeFeed,
  Highlight,
  HighlightOptions,
  HighlightTarget,
  HighlightText,
} from "./types"

export type {
  ChangeFeed,
  Highlight,
  HighlightOptions,
  HighlightResolver,
  HighlightTarget,
  HighlightText,
} from "./types"

const STYLE_ID = "ui-sdk-agent-driver-highlight"

/** 标记落在目标元素上的属性名。整包只用这一个命名空间，避免撞上宿主的 class。 */
const ATTR = "data-uis-agent-target"

const DEFAULT_VERBS: Record<string, string> = {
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

const DEFAULTS = {
  enabled: true,
  text: "agent {verb}「{label}」",
  dwellMs: 180,
  watchdogMs: 3000,
  fadeMs: 700,
  scrollIntoView: true,
}

/**
 * 样式由包自己注入：高亮是「包画的」，皮肤就必须归包，否则换一个宿主就得再抄一遍
 * 那两段 keyframes。可调的部分全部走 CSS 变量：
 *   --uis-agent-target-tone  描边色（默认落到宿主自己的 --agent-highlight）
 *   --uis-agent-fade-ms      淡出时长
 *
 * 角标是 `popover="manual"`：ui-sdk 的弹层都进 top layer，普通 z-index 压不过它们，
 * 不跟着入层的话，弹窗一开角标就消失在遮罩下面。入层后 UA 会给一套默认外观
 * （居中、fit-content、边框、background），必须逐项抹掉，否则位置会全错。
 */
const CSS = `
[${ATTR}] {
  outline: 2px solid var(--uis-agent-target-tone, var(--agent-highlight, #6366f1));
  outline-offset: 3px;
}
[${ATTR}="current"] {
  animation: uis-agent-target-pulse 1.4s ease-in-out infinite;
}
[${ATTR}="settled"] {
  animation: uis-agent-target-fade var(--uis-agent-fade-ms, 700ms) ease-out forwards;
}
.uis-agent-chip {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 2px 8px;
  border: 0;
  background: var(--uis-agent-target-tone, var(--agent-highlight, #6366f1));
  color: #fff;
  font: 500 11px/1.6 var(--ui-font-sans, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif);
  white-space: nowrap;
  pointer-events: none;
  display: inline-flex;
  align-items: center;
  gap: 0.35em;
  border-radius: 9999px;
  box-shadow: 0 2px 10px oklch(0 0 0 / 0.28);
  z-index: 2147483001;
}
.uis-agent-chip::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  background: currentColor;
  animation: uis-agent-chip-blink 1s ease-in-out infinite;
}
@keyframes uis-agent-target-pulse {
  0%, 100% {
    outline-color: var(--uis-agent-target-tone, var(--agent-highlight, #6366f1));
    box-shadow: 0 0 0 0 color-mix(in oklab, var(--uis-agent-target-tone, var(--agent-highlight, #6366f1)) 40%, transparent);
  }
  50% {
    outline-color: color-mix(in oklab, var(--uis-agent-target-tone, var(--agent-highlight, #6366f1)) 55%, transparent);
    box-shadow: 0 0 0 7px transparent;
  }
}
@keyframes uis-agent-target-fade {
  from {
    outline-color: var(--uis-agent-target-tone, var(--agent-highlight, #6366f1));
    box-shadow: 0 0 0 0 color-mix(in oklab, var(--uis-agent-target-tone, var(--agent-highlight, #6366f1)) 40%, transparent);
  }
  to {
    outline-color: transparent;
    box-shadow: 0 0 0 9px transparent;
  }
}
@keyframes uis-agent-chip-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.25; }
}
@media (prefers-reduced-motion: reduce) {
  [${ATTR}="current"], [${ATTR}="settled"], .uis-agent-chip::before {
    animation: none;
  }
}
`

type Resolved = {
  enabled: boolean
  resolve?: HighlightOptions["resolve"]
  tone?: string
  text: HighlightText
  verbs: Record<string, string>
  dwellMs: number
  watchdogMs: number
  fadeMs: number
  scrollIntoView: boolean
}

type Mark = {
  el: Element
  chip: HTMLElement | null
  timer: ReturnType<typeof setTimeout>
}

function resolve(input: HighlightOptions): Resolved {
  return {
    enabled: input.enabled ?? DEFAULTS.enabled,
    resolve: input.resolve,
    tone: input.tone,
    text: input.text ?? DEFAULTS.text,
    verbs: { ...DEFAULT_VERBS, ...input.verbs },
    dwellMs: input.dwellMs ?? DEFAULTS.dwellMs,
    watchdogMs: input.watchdogMs ?? DEFAULTS.watchdogMs,
    fadeMs: input.fadeMs ?? DEFAULTS.fadeMs,
    scrollIntoView: input.scrollIntoView ?? DEFAULTS.scrollIntoView,
  }
}

type Popover = HTMLElement & { showPopover?: () => void; hidePopover?: () => void }

/**
 * 「agent 正要动这里」的视觉层：目标元素一圈描边 + 一句跟着走的气泡。
 *
 * 纯 DOM，不认识 Vue/React，也不知道 ref 怎么变成元素——那是宿主的 `resolve`。
 * 包只负责三件事：把描边画出来、让气泡在被遮罩盖住之前就进 top layer、在变更
 * 落地后收干净。
 *
 * 生命周期刻意和 `allow` 对齐：`mark()` 等到「已经画过一帧 + dwellMs」才返回，
 * 所以调用方 await 它之后再做改动，人看到的一定是「先亮，后变」。
 */
export function createHighlight(options: HighlightOptions = {}): Highlight {
  let config = resolve(options)
  const doc = options.document ?? (typeof document === "undefined" ? undefined : document)

  const marks = new Map<string, Mark>()
  const keys = new WeakMap<Element, string>()
  let seq = 0
  let ticker = 0
  let watching = false
  let unsubscribe: (() => void) | null = null

  function ensureStyle(): void {
    if (!doc || doc.getElementById(STYLE_ID)) {
      return
    }
    const style = doc.createElement("style")
    style.id = STYLE_ID
    style.textContent = CSS
    doc.head.appendChild(style)
  }

  /** 颜色与时长写在根上是唯一能让任意目标元素继承到的方式。 */
  function applyVars(): void {
    if (!doc) {
      return
    }
    const root = doc.documentElement.style
    if (config.tone) {
      root.setProperty("--uis-agent-target-tone", config.tone)
    } else {
      root.removeProperty("--uis-agent-target-tone")
    }
    root.setProperty("--uis-agent-fade-ms", `${config.fadeMs}ms`)
  }

  function field(target: HighlightTarget, key: string): string {
    if (key === "verb") {
      return config.verbs[target.action ?? ""] ?? target.action ?? ""
    }
    if (key === "label") {
      return target.label ?? target.component ?? target.ref
    }
    if (key === "component" || key === "action" || key === "ref") {
      return target[key] ?? ""
    }
    return ""
  }

  function chipTextOf(target: HighlightTarget): string {
    if (typeof config.text === "function") {
      return config.text(target)
    }
    return config.text.replace(/\{(\w+)\}/g, (_, key: string) => field(target, key))
  }

  function view(): Window | null {
    return doc?.defaultView ?? null
  }

  function raise(chip: Popover): void {
    if (typeof chip.showPopover !== "function" || typeof chip.hidePopover !== "function") {
      return
    }
    try {
      if (chip.matches(":popover-open")) {
        chip.hidePopover()
      }
      chip.showPopover()
    } catch {
      // 引擎不支持或当前不可入层：跳过，气泡退化成普通 fixed 元素
    }
  }

  /**
   * 角标要和 affordances 的轮廓一样「最后入层」。
   *
   * 弹窗晚于点击才 `showPopover()`，所以点亮那一刻的 raise 挡不住随后铺开的遮罩；
   * `toggle` 不冒泡，只能在捕获阶段听。
   */
  function watchTopLayer(): void {
    if (watching || !doc) {
      return
    }
    watching = true
    doc.addEventListener(
      "toggle",
      (event) => {
        const target = event.target as Node | null
        // 自己入层也会派发 toggle；不理它，否则每次 raise 都再排一次 rAF
        for (const mark of marks.values()) {
          if (mark.chip && target === mark.chip) {
            return
          }
        }
        const next = (event as ToggleEvent).newState
        if (next && next !== "open") {
          return
        }
        const pending = [...marks.values()]
          .map((mark) => mark.chip)
          .filter((chip): chip is HTMLElement => !!chip)
        if (pending.length === 0) {
          return
        }
        requestAnimationFrame(() => {
          for (const chip of pending) {
            if (chip.isConnected) {
              raise(chip as Popover)
            }
          }
        })
      },
      true,
    )
  }

  function keyOf(el: Element): string {
    let key = keys.get(el)
    if (!key) {
      key = `el-${++seq}`
      keys.set(el, key)
    }
    return key
  }

  function place(el: Element, chip: HTMLElement): void {
    const win = view()
    if (!win) {
      return
    }
    const box = el.getBoundingClientRect()
    const width = chip.offsetWidth || 140
    const above = box.top > 36
    const left = Math.min(Math.max(8, box.left), Math.max(8, win.innerWidth - width - 8))
    chip.style.left = `${left}px`
    chip.style.top = `${above ? box.top - 6 : box.bottom + 6}px`
    chip.style.transform = above ? "translateY(-100%)" : "none"
  }

  /** 角标跟着元素走：滚动、开合弹层时都不会飘在原地。 */
  function trackChip(): void {
    const win = view()
    if (ticker || !win || typeof win.requestAnimationFrame !== "function") {
      return
    }
    const tick = (): void => {
      ticker = 0
      let more = false
      for (const mark of marks.values()) {
        if (mark.chip && mark.el.isConnected) {
          place(mark.el, mark.chip)
          more = true
        }
      }
      if (more) {
        ticker = win.requestAnimationFrame(tick)
      }
    }
    ticker = win.requestAnimationFrame(tick)
  }

  function demote(key: string): void {
    const mark = marks.get(key)
    if (!mark || mark.el.getAttribute(ATTR) !== "current") {
      return
    }
    mark.el.setAttribute(ATTR, "settled")
    if (mark.chip) {
      mark.chip.remove()
      mark.chip = null
    }
    clearTimeout(mark.timer)
    mark.timer = setTimeout(() => drop(key), config.fadeMs)
  }

  function drop(key: string): void {
    const mark = marks.get(key)
    if (!mark) {
      return
    }
    clearTimeout(mark.timer)
    mark.el.removeAttribute(ATTR)
    mark.chip?.remove()
    marks.delete(key)
  }

  /** 点亮一个元素，并把它变成当前唯一的主角。 */
  function show(key: string, el: Element, text: string): void {
    for (const other of [...marks.keys()]) {
      demote(other)
    }

    if (config.scrollIntoView) {
      try {
        el.scrollIntoView({ block: "nearest", inline: "nearest" })
      } catch {
        // jsdom 没实现；真实浏览器不会走到这里
      }
    }

    ensureStyle()
    applyVars()

    const chip = doc!.createElement("div")
    chip.className = "uis-agent-chip"
    chip.setAttribute("aria-hidden", "true")
    chip.setAttribute("popover", "manual")
    chip.textContent = text
    doc!.body.appendChild(chip)
    raise(chip)

    el.setAttribute(ATTR, "current")
    marks.set(key, { el, chip, timer: setTimeout(() => demote(key), config.watchdogMs) })
    place(el, chip)
    trackChip()
    watchTopLayer()
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((done) => setTimeout(done, ms))
  }

  /** 等浏览器真的画过一帧。两次 rAF 之间必定有一次绘制。 */
  function afterPaint(): Promise<void> {
    const win = view()
    return new Promise((done) => {
      if (!win || typeof win.requestAnimationFrame !== "function") {
        setTimeout(done, 16)
        return
      }
      win.requestAnimationFrame(() => win.requestAnimationFrame(() => done()))
    })
  }

  function valid(el: Element | null | undefined): el is Element {
    return !!el && el.isConnected
  }

  async function mark(target: HighlightTarget): Promise<boolean> {
    if (!config.enabled || !doc || !config.resolve) {
      return false
    }
    let el: Element | null | undefined
    try {
      el = config.resolve(target)
    } catch {
      return false
    }
    if (!valid(el)) {
      return false
    }
    show(target.ref || keyOf(el), el, chipTextOf(target))
    await afterPaint()
    if (config.dwellMs > 0) {
      await sleep(config.dwellMs)
    }
    return true
  }

  async function markElement(
    el: Element,
    text = "",
    { dwellMs = config.dwellMs }: { dwellMs?: number } = {},
  ): Promise<boolean> {
    if (!config.enabled || !doc || !valid(el)) {
      return false
    }
    show(keyOf(el), el, text)
    await afterPaint()
    if (dwellMs > 0) {
      await sleep(dwellMs)
    }
    return true
  }

  function settle(ref?: string): void {
    if (ref && marks.has(ref)) {
      demote(ref)
      return
    }
    for (const key of [...marks.keys()]) {
      demote(key)
    }
  }

  function clear(): void {
    for (const key of [...marks.keys()]) {
      drop(key)
    }
  }

  function update(patch: Partial<HighlightOptions>): void {
    config = resolve({ ...config, ...patch })
    applyVars()
    if (!config.enabled) {
      clear()
    }
  }

  function follow(source: ChangeFeed): () => void {
    unsubscribe?.()
    unsubscribe = source.subscribe((change) => {
      if (change.source === "agent") {
        settle()
      }
    })
    return () => {
      unsubscribe?.()
      unsubscribe = null
    }
  }

  function raiseAll(): void {
    for (const mark of marks.values()) {
      if (mark.chip?.isConnected) {
        raise(mark.chip as Popover)
      }
    }
  }

  function destroy(): void {
    unsubscribe?.()
    unsubscribe = null
    clear()
  }

  return {
    mark,
    markElement,
    settle,
    clear,
    update,
    setEnabled: (enabled: boolean) => update({ enabled }),
    follow,
    raise: raiseAll,
    destroy,
  }
}
