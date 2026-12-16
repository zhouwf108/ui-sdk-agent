/**
 * 打字机：把"一批到达的字"摊成逐字显示。
 *
 * 为什么前端需要这一层：模型侧的增量不是均匀的 —— 实测一句话的散文会在 200ms 内分几条
 * 一起到达，界面块之后那段更是一次来六七条。收到就整段贴上去，看起来就是"一次性输出"。
 * 这里只改**显示节奏**，不改数据：`turns` 里的文本始终是完整的，界面只是慢一点追上它。
 *
 * 两条边界：
 * - 只对**正在生成那一轮的最后一段文字**生效。已完成的轮次、以及界面消息之前的文字，
 *   一律整段显示 —— 那些内容早就到齐了，再慢慢打只是拖慢阅读。
 * - 积压多的时候提速（见 `revealStep`），否则上游一次给 60 字、这里 40 字/秒，会越落越远。
 */
import { ref } from "vue"

/** 打字机盯的那一段：哪一轮、哪一个文本块、现在有多长。 */
export interface TypingTail {
  /** `turnId#blockIndex`，换段就换 key。 */
  key: string
  turnId: string
  /** 这段文字当前的总长度（随流式增长）。 */
  length: number
}

/** 常速：约 40 字/秒，接近人读中文的舒适速度。 */
const BASE_PER_SECOND = 40
/** 积压超过这个字数就不再"一字一字"，改用追赶速度。 */
const BACKLOG_FAST = 60
const FAST_PER_SECOND = 240

/**
 * 这一帧该吐出多少字。
 *
 * 最少 1 字：60fps 下若按 40 字/秒算，单帧不足 1 字，往下取整会永远吐不出来。
 */
export function revealStep(backlog: number, dtMs: number): number {
  if (backlog <= 0) return 0
  const rate = backlog > BACKLOG_FAST ? FAST_PER_SECOND : BASE_PER_SECOND
  return Math.min(backlog, Math.max(1, Math.round((rate * Math.max(0, dtMs)) / 1000)))
}

export function useTypewriter(tail: () => TypingTail | null) {
  const key = ref("")
  const shown = ref(0)

  /** 推进一帧；`dtMs` 由调用方给，方便测试不依赖真实时钟。 */
  function advance(dtMs: number): void {
    const current = tail()
    if (!current) {
      key.value = ""
      shown.value = 0
      return
    }
    if (current.key !== key.value) {
      key.value = current.key
      shown.value = 0
    }
    if (shown.value >= current.length) {
      // 上游暂时没有新字，计数器停在长度上，不再变化。
      shown.value = current.length
      return
    }
    shown.value = Math.min(current.length, shown.value + revealStep(current.length - shown.value, dtMs))
  }

  /**
   * 取一段该显示多少：只有当前这一段会被截断，其余原样。
   *
   * 注意这里不复用 `key` 做判断：第一帧 `advance` 还没跑过，`key` 是空的，
   * 若按 `key` 比对就会把整段直接露出来（浏览器里是一帧闪现，测试里则完全看不出打字）。
   * 所以按"现在是不是这段"判断，段落对得上但尚未同步时按 0 个字算。
   */
  function textOf(blockKey: string, full: string): string {
    const current = tail()
    if (!current || current.key !== blockKey) return full
    const revealed = key.value === blockKey ? Math.min(shown.value, full.length) : 0
    return full.slice(0, revealed)
  }

  /** 这一轮是否还有字没打完（用来决定要不要显示"卡住了"的提示）。 */
  function isRevealing(turnId: string): boolean {
    const current = tail()
    return Boolean(current && current.turnId === turnId && shown.value < current.length)
  }

  return { advance, textOf, isRevealing, shown, key }
}
