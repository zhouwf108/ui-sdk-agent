import type {
  Affordances,
  AffordancesOptions,
  AffordanceBadgeText,
  DriverState,
  StateSource,
} from "./types"

const STYLE_ID = "ui-sdk-agent-driver-affordances"

const DEFAULT_BADGE: Required<AffordanceBadgeText> = {
  busy: "agent 正在操作此页面",
  waiting: "等待你确认",
  task: "agent：{label}",
  taskWaiting: "等待你确认：{label}",
}

const DEFAULTS = {
  enabled: true,
  tone: "var(--agent-highlight, #6366f1)",
  waitingTone: "var(--agent-wait, #f59e0b)",
  minOnMs: 1500,
  idleMs: 1000,
  watchTopLayer: true,
}

const CSS = `
.uis-agent-frame {
  position: fixed;
  inset: 0;
  /* 作为 popover 时 UA 会给它一套默认外观（居中、fit-content、边框、内边距），
     不抹掉的话整屏轮廓会缩成角标周围的一小块 */
  width: auto;
  height: auto;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  overflow: hidden;
  pointer-events: none;
  opacity: 0;
  transition: opacity 180ms ease;
  z-index: 2147483000;
}
.uis-agent-frame[data-state="on"],
.uis-agent-frame[data-state="waiting"] { opacity: 1; }
.uis-agent-glow {
  position: absolute;
  inset: 0;
  display: block;
  box-shadow:
    inset 0 0 0 2px var(--uis-agent-tone),
    inset 0 0 34px 2px var(--uis-agent-tone),
    inset 0 0 120px 12px var(--uis-agent-tone);
  opacity: 0.45;
  animation: uis-agent-breathe 2.2s ease-in-out infinite;
}
.uis-agent-frame[data-state="waiting"] .uis-agent-glow {
  box-shadow:
    inset 0 0 0 2px var(--uis-agent-wait-tone),
    inset 0 0 34px 2px var(--uis-agent-wait-tone),
    inset 0 0 120px 12px var(--uis-agent-wait-tone);
}
.uis-agent-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgb(17 24 39 / 0.86);
  color: #fff;
  font: 12px/1.4 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
@keyframes uis-agent-breathe {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .uis-agent-glow { animation: none; opacity: 0.8; }
}
`

type Resolved = {
  enabled: boolean
  tone: string
  waitingTone: string
  minOnMs: number
  idleMs: number
  watchTopLayer: boolean
  badge: Required<AffordanceBadgeText>
}

function resolve(input: Partial<Omit<Resolved, "badge">> & { badge?: AffordanceBadgeText }): Resolved {
  return {
    enabled: input.enabled ?? DEFAULTS.enabled,
    tone: input.tone ?? DEFAULTS.tone,
    waitingTone: input.waitingTone ?? DEFAULTS.waitingTone,
    minOnMs: input.minOnMs ?? DEFAULTS.minOnMs,
    idleMs: input.idleMs ?? DEFAULTS.idleMs,
    watchTopLayer: input.watchTopLayer ?? DEFAULTS.watchTopLayer,
    badge: { ...DEFAULT_BADGE, ...input.badge },
  }
}

const fill = (template: string, label: string): string => template.replace("{label}", label)

type Popover = HTMLElement & { showPopover?: () => void; hidePopover?: () => void }

/**
 * 「这个页面正由 agent 操作」的视觉层：一圈呼吸轮廓 + 一个角标。
 *
 * 纯 DOM，不认识 Vue/React；只读 driver 的状态，不参与任何决策。三个细节是关键：
 *
 * 1. **进 top layer**。ui-sdk 的弹层都是 `popover="manual"` + `showPopover()`，
 *    普通 z-index 压不过；这里用同一招，并监听 `toggle`（不冒泡，得在捕获阶段听）
 *    把轮廓重新抬到最上面，否则弹窗遮罩一铺，呼吸就被压暗了。
 * 2. **等人确认时不灭，只换色**。灯灭会让人以为 agent 走了，而等待态恰恰最需要被看见。
 * 3. **最短点亮时间**。三两步的操作原本不到一秒，不设下限就像「什么都没发生」。
 */
export function createAffordances(options: AffordancesOptions = {}): Affordances {
  let config = resolve(options)
  const doc = options.document ?? (typeof document === "undefined" ? undefined : document)

  let frame: HTMLDivElement | null = null
  let badge: HTMLSpanElement | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let shownAt = 0
  let promoteScheduled = false
  let teardownWatch: (() => void) | null = null
  let state: DriverState | null = null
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

  function raise(el: Popover): void {
    if (typeof el.showPopover !== "function" || typeof el.hidePopover !== "function") {
      return
    }
    try {
      if (el.matches(":popover-open")) {
        el.hidePopover()
      }
      el.showPopover()
    } catch {
      // 引擎不支持或当前不可入层：跳过，不值得打断操作
    }
  }

  function promote(): void {
    if (frame?.isConnected) {
      raise(frame)
    }
  }

  /**
   * 合并同一帧内的多次抬升请求，并且赶在绘制之前做。
   *
   * 为什么用微任务：`<dialog>.showModal()` 会改 `open` 属性，MutationObserver
   * 的回调就是微任务；在这里把自己重新入层，浏览器还没画下一帧，遮罩铺上来时
   * 轮廓已经在它上面了，中间不会出现「被压暗」的一帧。
   */
  function schedulePromote(): void {
    if (promoteScheduled || !frame?.isConnected || frame.dataset.state === "off") {
      return
    }
    promoteScheduled = true
    queueMicrotask(() => {
      promoteScheduled = false
      promote()
    })
  }

  /**
   * 自动跟着顶层的层序走，宿主不必在每个弹窗后面手动 `raise()`。
   *
   * 三条来源，缺一不可：
   * - `toggle` / `beforetoggle`：popover（ui-sdk 的弹层）走这条，`beforetoggle`
   *   比实际入层早一步，微任务里抬升能零帧差；
   * - `MutationObserver` 看 `open` 属性：`<dialog>.showModal()` 在所有引擎里都会
   *   改这个属性，而 `toggle` 有的引擎不派发、或者派发得晚；
   * - 自己入层也会派发事件，必须按 `frame.contains(target)` 挡掉，否则自激。
   */
  function watchTopLayer(): void {
    if (teardownWatch || !doc || !config.watchTopLayer) {
      return
    }
    const view = doc.defaultView
    if (!view) {
      return
    }

    const onToggle = (event: Event): void => {
      const target = event.target as Node | null
      if (!target || frame?.contains(target)) {
        return
      }
      const next = (event as ToggleEvent).newState
      if (next === "closed") {
        return
      }
      schedulePromote()
    }

    const observer = new view.MutationObserver((records) => {
      for (const record of records) {
        const el = record.target as Element
        if (el.tagName === "DIALOG" && el.hasAttribute("open")) {
          schedulePromote()
          return
        }
      }
    })

    doc.addEventListener("toggle", onToggle, true)
    doc.addEventListener("beforetoggle", onToggle, true)
    observer.observe(doc.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    })

    teardownWatch = () => {
      doc.removeEventListener("toggle", onToggle, true)
      doc.removeEventListener("beforetoggle", onToggle, true)
      observer.disconnect()
      teardownWatch = null
    }
  }

  function setState(next: "on" | "waiting" | "off"): void {
    if (!frame) {
      return
    }
    frame.dataset.state = next
    if (badge && state) {
      badge.textContent = badgeText(state)
    }
  }

  function badgeText(current: DriverState): string {
    const progress =
      current.run && current.run.steps > 0 ? ` · ${current.run.step}/${current.run.steps}` : ""
    if (current.phase === "waiting") {
      return current.task ? fill(config.badge.taskWaiting, current.task.label) : config.badge.waiting
    }
    if (current.task) {
      return `${fill(config.badge.task, current.task.label)}${progress}`
    }
    return `${config.badge.busy}${progress}`
  }

  function ensure(): void {
    if (!doc) {
      return
    }
    if (frame?.isConnected) {
      return
    }

    ensureStyle()

    frame = doc.createElement("div")
    frame.className = "uis-agent-frame"
    frame.dataset.state = "off"
    frame.setAttribute("aria-hidden", "true")
    frame.setAttribute("popover", "manual")
    frame.style.setProperty("--uis-agent-tone", config.tone)
    frame.style.setProperty("--uis-agent-wait-tone", config.waitingTone)

    const glow = doc.createElement("span")
    glow.className = "uis-agent-glow"
    frame.appendChild(glow)

    badge = doc.createElement("span")
    badge.className = "uis-agent-badge"
    badge.textContent = config.badge.busy
    frame.appendChild(badge)

    doc.body.appendChild(frame)
    raise(frame)
    watchTopLayer()
  }

  /**
   * 该不该收灯：等人确认时不收；**还有任务或一轮 act 在跑也不收**。
   *
   * 这一条是关键：闲置计时器只是兜底，不能替「结束」做决定。少了 busy 判断，
   * agent 在两步之间想超过 1 秒，灯就会被计时器收掉，下一次状态变化再亮起来——
   * 人看到的就是「呼吸灯一断一断」。
   */
  function closeWhenAllowed(): void {
    if (!frame || state?.phase === "waiting" || state?.phase === "busy") {
      return
    }
    const left = config.minOnMs - (Date.now() - shownAt)
    if (left > 0) {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (state?.phase !== "waiting" && state?.phase !== "busy") {
          setState("off")
        }
      }, left)
      return
    }
    setState("off")
  }

  function turnOn(): void {
    if (!config.enabled) {
      return
    }
    ensure()
    if (!frame) {
      return
    }
    if (frame.dataset.state !== "on") {
      shownAt = Date.now()
    }
    setState("on")
    raise(frame)
    clearTimeout(timer)
    timer = setTimeout(
      closeWhenAllowed,
      Math.max(config.idleMs, config.minOnMs - (Date.now() - shownAt)),
    )
  }

  function turnWaiting(): void {
    if (!config.enabled) {
      return
    }
    ensure()
    if (!frame) {
      return
    }
    clearTimeout(timer)
    setState("waiting")
    raise(frame)
  }

  function apply(next: DriverState): void {
    state = next
    if (!config.enabled) {
      clearTimeout(timer)
      setState("off")
      return
    }
    if (next.phase === "idle" || next.phase === "disposed") {
      clearTimeout(timer)
      closeWhenAllowed()
      return
    }
    if (next.phase === "waiting") {
      turnWaiting()
      return
    }
    if (badge) {
      badge.textContent = badgeText(next)
    }
    turnOn()
  }

  function update(patch: Partial<AffordancesOptions>): void {
    const previous = config
    config = resolve({
      ...previous,
      ...patch,
      badge: { ...previous.badge, ...patch.badge },
    })
    if (frame) {
      frame.style.setProperty("--uis-agent-tone", config.tone)
      frame.style.setProperty("--uis-agent-wait-tone", config.waitingTone)
    }
    if (!config.watchTopLayer) {
      teardownWatch?.()
    } else if (frame?.isConnected) {
      watchTopLayer()
    }
    if (!config.enabled) {
      clearTimeout(timer)
      setState("off")
      return
    }
    if (state) {
      apply(state)
    }
  }

  return {
    mount() {
      if (config.enabled) {
        ensure()
      }
    },

    unmount() {
      unsubscribe?.()
      unsubscribe = null
      teardownWatch?.()
      clearTimeout(timer)
      timer = undefined
      frame?.remove()
      frame = null
      badge = null
      state = null
    },

    update,

    setEnabled(enabled) {
      update({ enabled })
    },

    follow(source: StateSource) {
      unsubscribe?.()
      unsubscribe = source.subscribe(apply)
      return () => {
        unsubscribe?.()
        unsubscribe = null
      }
    },

    raise() {
      if (frame?.isConnected) {
        raise(frame)
      }
    },
  }
}
