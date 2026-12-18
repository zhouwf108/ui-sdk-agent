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
    "border-radius": "var(--a2ui-card-border-radius, var(--ui-radius, 0.5rem))",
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

/**
 * `Button` 里唯一不属于部件的形态：`borderless`。
 *
 * ui-sdk 的 `Button` 只定义了 `data-variant="solid"` 与 `"destructive"` 两套样式，
 * **没有 `ghost`**：把 `borderless` 映射到 `data-variant="ghost"` 是空操作 —— 属性
 * 写上了、样式不存在，看起来和普通按钮一模一样。这一档只能由渲染器补：无底、无框、
 * 无内边距，文字取底座的主色。
 *
 * `default` / `primary` 一律交给部件（`primary` → `data-variant="solid"`），渲染器
 * 不重复描述"按钮长什么样" —— 那会和底座的设计系统打架。
 */
export function buttonStyle(variant: unknown): Record<string, string> | undefined {
  if (variant !== "borderless") return undefined
  return {
    padding: "var(--a2ui-button-borderless-padding, 0)",
    // 描边用长写：`border` 简写里带 `var()` 时，部分 CSSOM 实现会把**整条**内联样式丢弃。
    "border-width": "var(--a2ui-button-borderless-border-width, 0)",
    background: "var(--a2ui-button-borderless-background, none)",
    color: "var(--a2ui-button-borderless-color, var(--ui-primary, inherit))",
  }
}

/**
 * `@checks` 失败时的描边与聚焦环。
 *
 * 底座的 invalid 分支并不齐：裸 `input` / `textarea` 有 `[data-invalid]`（红边），
 * 聚焦时还把全局 4px 环染成 20% 红；但另外两类没有：
 * - 数字框 `[data-slot="number-input-control"]` 根本没写 `[data-invalid]` ——
 *   必填校验只红提示文字，边框一路是 `--ui-input`，聚焦还更黑（`--ui-ring-border`）；
 * - 日期 / 时间 / 密码这类“一个盒子包自己零件”的控件有红边，可聚焦规则又固定画
 *   `outline: 4px solid var(--ui-ring)` 实心灰环，4px 灰环把 1px 红边淹掉，
 *   看起来就是“默认红、一聚焦反而变黑”。
 *
 * 缺的这两处由渲染器补一次，四种输入在 invalid 时才是一个样子：红边 + 淡红环。
 * 裸 `input` / `textarea` 不走这条（底座已经完整）。颜色留 `--a2ui-invalid-border`。
 */
export function invalidFieldStyle(invalid: true | undefined): Record<string, string> | undefined {
  if (!invalid) return undefined
  const color = "var(--a2ui-invalid-border, var(--ui-destructive))"
  return {
    // 描边用长写：`border` 简写里带 `var()` 时，部分 CSSOM 实现会把整条内联样式丢弃。
    "border-color": color,
    // 与底座给裸 input 的写法一致：环只染红，不换成一圈实心红。
    "outline-color": `color-mix(in oklab, ${color} 20%, transparent)`,
  }
}

/**
 * 次要文字（`Text` 的 `variant: "caption"`、媒体描述）。
 *
 * 协议里 `variant` 只有 `caption` / `body` 两个值，`caption` 的语义是"弱化"。
 * 字号跟底座自己的小字一致（`--ui-font-size - 0.0625rem`，和 `FieldError` /
 * `FieldLabel` 同一档），颜色取 `--ui-muted-foreground`，暗色模式由底座负责。
 */
export function captionStyle(): Record<string, string> {
  return {
    "font-size": "var(--a2ui-text-caption-font-size, calc(var(--ui-font-size, 0.8125rem) - 0.0625rem))",
    color: "var(--a2ui-text-caption-color, var(--ui-muted-foreground, #6b7280))",
  }
}

/**
 * `Image` 的六个 `variant`。
 *
 * 这是协议字段（`icon` / `avatar` / `smallFeature` / `mediumFeature` /
 * `largeFeature` / `header`），不是审美选项：不给尺寸，模型写 `variant: "avatar"`
 * 只会得到一张满宽大图。数值对齐官方 Lit 参考实现（24 / 40 / 100 / 400 / 200），
 * 但用 ui-sdk 的 4px 栅格表示，宿主换 `--ui-spacing` 时整族一起缩放。
 *
 * `mediumFeature`（默认值）不入侵，图片宽度由父容器决定。
 */
export function imageVariantStyle(variant: unknown): Record<string, string> | undefined {
  const size = (n: number, name: string) => `var(--a2ui-image-${name}, calc(var(--ui-spacing, 0.25rem) * ${n}))`
  switch (variant) {
    case "icon":
      return { width: size(6, "icon-size"), height: size(6, "icon-size") }
    case "avatar":
      return {
        width: size(10, "avatar-size"),
        height: size(10, "avatar-size"),
        "border-radius": "50%",
      }
    case "smallFeature":
      return { "max-width": size(25, "small-feature-size") }
    case "largeFeature":
      return { "max-height": size(100, "large-feature-size") }
    case "header":
      // 官方只给高度；宽度交给父容器 / 宿主（这里设死 100% 的话，宿主想收窄只能 `!important`）。
      return { height: size(50, "header-size") }
    default:
      return undefined
  }
}

/**
 * `ChoicePicker.displayStyle: "chips"` 的容器。
 *
 * chips 的语义是"一排可按下的小块"：官方参考实现也是 `role="group"` + `button[aria-pressed]`，
 * 正好等于底座的 `ToggleGroup`，所以这里直接用部件、不自己画 pill。要补的只有两条
 * 分段控件没有的布局：允许换行、块与块之间留缝（分段控件是相邻拼接的）。
 */
export function chipsGroupStyle(): Record<string, string> {
  return {
    "flex-wrap": "wrap",
    gap: "var(--a2ui-choicepicker-gap, calc(var(--ui-spacing, 0.25rem) * 2))",
    // 分段控件为"拼接"留的 1px 起始内边距，换行后会让首块错位。
    "padding-inline-start": "0",
  }
}

/** 单个 chip：解除与相邻块的拼接，圆角回到底座 token（换行时首尾圆角不再错位）。 */
export function chipStyle(): Record<string, string> {
  return {
    "margin-inline-start": "0",
    "border-radius": "var(--a2ui-choicepicker-chip-border-radius, var(--ui-radius, 0.5rem))",
  }
}

/**
 * `Video` 的最小几何。
 *
 * `<video>` 是 inline 元素、默认按内在尺寸渲染：不设 `width: 100%` 时它比容器窄，
 * 还会在基线上留一条缝。官方参考实现同样给 `width: 100%` + `display: block`，
 * 这里只是把数值交给变量。
 */
export function videoStyle(): Record<string, string> {
  return {
    display: "block",
    width: "var(--a2ui-video-width, 100%)",
    height: "auto",
    "max-width": "100%",
  }
}
