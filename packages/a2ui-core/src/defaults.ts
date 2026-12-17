/**
 * 协议表达不出来、但不给就不可用的最小几何。
 *
 * A2UI 1.0 的容器组件只有结构语义：`Row` / `Column` / `List` 有 `children` /
 * `justify` / `align` / `weight`，没有 `gap`、`padding`、`margin`；`Card` 只有
 * `child` 与 `weight`。也就是说“行与行之间该空多少”这件事，模型无论怎么写都
 * 表达不出来 —— 渲染方不给默认值，所有字段就会紧贴在一起。
 *
 * 这里只给最小几何，不含设计 token：每条都留一个 `--a2ui-*` 变量，
 * 宿主写一行就能接管或关掉（`--a2ui-gap: 0`）。颜色的兜底值只在宿主
 * 没引 `@ui-sdk/core/web.css` 时生效。
 */

/**
 * `Row` / `Column` / `List` 的统一兜底间距。
 *
 * 以 `--ui-spacing` 为基准（ui-sdk 的 4px 栅格），三倍即 12px，比
 * `Field` 内部标签与控件之间的间距大一档，字段组之间才分得开。
 */
export const STACK_GAP = "var(--a2ui-gap, calc(var(--ui-spacing, 0.25rem) * 3))"

/**
 * 按容器类型取间距：`Row` / `Column` / `List` 各留一个变量。
 *
 * 一套界面里行列要的间距往往不是一个值 —— 并排的字段要紧凑，纵向的字段组要
 * 松，列表项又走另一种节奏；而内联样式优先级高于任何类选择器，不给变量的话
 * 宿主只能 `!important`。所以这里做成传统组件库 `gap` 属性的等价物：
 * 三级回退 `--a2ui-<kind>-gap` → `--a2ui-gap` → 4px 栅格的三倍。
 *
 * 形状对齐官方 Lit 参考实现（`--a2ui-row-gap` / `--a2ui-column-gap` /
 * `--a2ui-list-gap`，默认 `--a2ui-spacing-m` 即 16px、竖向列表 8px），
 * 数值仍取更紧的 12px 并留 `--a2ui-gap` 一级统一改。
 */
export function stackGap(kind: "row" | "column" | "list"): string {
  return `var(--a2ui-${kind}-gap, ${STACK_GAP})`
}

/**
 * `Card` 的最小几何。
 *
 * 协议里 `Card` 只是个分组容器，没有内边距与描边 —— 不给的话文字会贴着
 * 对话气泡或表单边界，和 `Column` 没有区别。底色不算几何，留给宿主。
 */
export function cardStyle(): Record<string, string> {
  return {
    padding: "var(--a2ui-card-padding, calc(var(--ui-spacing, 0.25rem) * 4))",
    // 描边拆成三条长写：`border` 简写带 `var()` 时，部分 CSSOM 实现会把整条样式丢弃。
    "border-width": "var(--a2ui-card-border-width, 1px)",
    "border-style": "var(--a2ui-card-border-style, solid)",
    "border-color": "var(--a2ui-card-border-color, var(--ui-border, rgba(0, 0, 0, 0.12)))",
    "border-radius": "var(--a2ui-card-radius, var(--ui-radius, 0.5rem))",
  }
}

/**
 * 错误提示槽的固定高度：一行字。
 *
 * `@checks` 是实时求值的，提示出现与消失之间字段会跳一行高；一行里有多个
 * 字段、又用了 `align: "center"` 时，整行都会跟着重新居中。槽常驻、只切
 * 文本，高度就不变。值取 ui-sdk 的正文字号与行高，宿主换字号时跟着走。
 */
export function errorSlotStyle(): Record<string, string> {
  return { "min-height": "calc(var(--ui-font-size, 0.8125rem) * var(--ui-line-height, 1.5))" }
}
