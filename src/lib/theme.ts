import { reactive, watch } from "vue"

/**
 * 在线主题编辑的数据层。
 *
 * 只碰 `@ui-sdk/core/web.css` 里那批 `--ui-*` 变量：组件本身不带样式，
 * 默认皮肤全部由这些变量驱动（颜色、圆角、间距、字号、行高、字体），
 * 所以改一个变量，预览页里所有组件会一起变。
 *
 * 覆盖写进 `document.documentElement.style`，而不是写在预览页容器上：
 * Dialog / Select / Toast 这些会 portal 到 body 的组件只认 :root 上的变量。
 */

export type ColorToken = {
  /** CSS 自定义属性名，如 `--ui-background`。 */
  token: string
  label: string
  hint: string
}

export type RangeToken = {
  token: string
  label: string
  hint: string
  min: number
  max: number
  step: number
  unit: string
  /** 默认皮肤（含本项目 style.css 的圆角覆盖）下的取值。 */
  fallback: number
}

export const COLOR_TOKENS: ColorToken[] = [
  { token: "--ui-background", label: "背景", hint: "页面、弹窗、输入框的底色" },
  { token: "--ui-foreground", label: "前景", hint: "正文颜色，也是主色的来源" },
  { token: "--ui-muted", label: "弱背景", hint: "悬停、轨道、分区底色" },
  { token: "--ui-muted-foreground", label: "次要文字", hint: "说明、占位符、时间" },
  { token: "--ui-border", label: "描边", hint: "分割线与容器边框" },
  { token: "--ui-input", label: "控件边框", hint: "输入框、按钮的边线" },
  { token: "--ui-primary", label: "主色", hint: "选中态、指示条、实心按钮" },
  { token: "--ui-primary-foreground", label: "主色文字", hint: "实心按钮上的反白字" },
  { token: "--ui-destructive", label: "危险色", hint: "删除按钮与错误状态" },
  { token: "--ui-ring", label: "焦点光晕", hint: "键盘焦点时的外圈" },
  { token: "--ui-ring-border", label: "焦点描边", hint: "获得焦点时控件边线" },
]

export const RANGE_TOKENS: RangeToken[] = [
  { token: "--ui-radius", label: "圆角", hint: "所有控件与弹窗", min: 0, max: 24, step: 1, unit: "px", fallback: 8 },
  { token: "--ui-spacing", label: "间距基数", hint: "内边距按它成倍计算", min: 2, max: 8, step: 0.5, unit: "px", fallback: 4 },
  { token: "--ui-font-size", label: "字号", hint: "组件默认文字大小", min: 11, max: 18, step: 0.5, unit: "px", fallback: 13 },
  { token: "--ui-line-height", label: "行高", hint: "多行文字与面板", min: 1.2, max: 2, step: 0.05, unit: "", fallback: 1.5 },
]

export const FONT_STACKS = [
  {
    label: "系统默认",
    value: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
  { label: "衬线", value: 'Georgia, "Songti SC", "Times New Roman", serif' },
  { label: "等宽", value: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
  { label: "黑体", value: '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif' },
]

export type ThemePreset = {
  id: string
  label: string
  hint: string
  values: Record<string, string>
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: "default", label: "内置默认", hint: "清空全部覆盖，回到 web.css 的取值", values: {} },
  {
    id: "soft",
    label: "柔和圆角",
    hint: "大圆角 + 稍宽的间距，偏应用的观感",
    values: {
      "--ui-radius": "14px",
      "--ui-spacing": "4.5px",
      "--ui-font-size": "13.5px",
    },
  },
  {
    id: "compact",
    label: "紧凑",
    hint: "小圆角、密间距，适合数据密集的表格",
    values: {
      "--ui-radius": "4px",
      "--ui-spacing": "3px",
      "--ui-font-size": "12px",
      "--ui-line-height": "1.35",
    },
  },
  {
    id: "ocean",
    label: "海蓝",
    hint: "蓝色主色 + 冷色描边",
    values: {
      "--ui-background": "#f7fbff",
      "--ui-foreground": "#0b2545",
      "--ui-muted": "#e8f1fb",
      "--ui-muted-foreground": "#5b7291",
      "--ui-border": "#cfe0f5",
      "--ui-input": "#a9c4e4",
      "--ui-primary": "#0b6bcb",
      "--ui-primary-foreground": "#ffffff",
      "--ui-destructive": "#c02626",
      "--ui-ring": "#bcd7f5",
      "--ui-ring-border": "#0b6bcb",
      "--ui-radius": "10px",
    },
  },
  {
    id: "sand",
    label: "暖砂",
    hint: "米色底 + 陶土色主色",
    values: {
      "--ui-background": "#fdf8f3",
      "--ui-foreground": "#2b2118",
      "--ui-muted": "#f5ece1",
      "--ui-muted-foreground": "#8a7561",
      "--ui-border": "#e6d8c8",
      "--ui-input": "#c9b49c",
      "--ui-primary": "#a0522d",
      "--ui-primary-foreground": "#fff8f0",
      "--ui-destructive": "#b3261e",
      "--ui-ring": "#efdcc8",
      "--ui-ring-border": "#a0522d",
      "--ui-radius": "12px",
      "--ui-font-size": "14px",
    },
  },
  {
    id: "ink",
    label: "墨黑",
    hint: "深色画布，验证颜色变量是否全都到位",
    values: {
      "--ui-background": "#0b0b0c",
      "--ui-foreground": "#f4f4f5",
      "--ui-muted": "#1c1c1f",
      "--ui-muted-foreground": "#a1a1aa",
      "--ui-border": "#2a2a2e",
      "--ui-input": "#52525b",
      "--ui-primary": "#f4f4f5",
      "--ui-primary-foreground": "#0b0b0c",
      "--ui-destructive": "#ff6b6b",
      "--ui-ring": "#2a2a2e",
      "--ui-ring-border": "#52525b",
      "--ui-radius": "8px",
    },
  },
]

/** 当前覆盖的变量，空对象表示完全用内置默认。 */
export const overrides = reactive<Record<string, string>>({})

const KNOWN = [...COLOR_TOKENS.map((item) => item.token), ...RANGE_TOKENS.map((item) => item.token), "--ui-font-sans"]

function writeToRoot() {
  if (typeof document === "undefined") return
  const root = document.documentElement
  for (const token of KNOWN) {
    const value = overrides[token]?.trim()
    if (value) root.style.setProperty(token, value)
    else root.style.removeProperty(token)
  }
}

watch(overrides, writeToRoot, { deep: true })

/** 写入一个变量；传空字符串等于撤掉这条覆盖。 */
export function setToken(token: string, value: string) {
  const next = value.trim()
  if (next) overrides[token] = next
  else delete overrides[token]
}

export function clearTheme() {
  for (const token of Object.keys(overrides)) delete overrides[token]
}

export function applyPreset(preset: ThemePreset) {
  clearTheme()
  Object.assign(overrides, preset.values)
}

/** 把当前覆盖导出成一段可以直接贴进样式表的 CSS。 */
export function themeCss(): string {
  const rows = Object.entries(overrides).filter(([, value]) => value.trim())
  if (rows.length === 0) {
    return ":root {\n  /* 目前没有任何覆盖，全部使用 web.css 的内置取值 */\n}"
  }
  return `:root {\n${rows.map(([token, value]) => `  ${token}: ${value};`).join("\n")}\n}`
}

/**
 * 把变量解析成浏览器算出来的颜色。
 *
 * 默认值里不少是 `light-dark(...)` 或 `var(...)`，直接读自定义属性只会拿到原始
 * token 流；挂一个隐藏元素、把 `var(--x)` 当背景色赋值再读回 computed 值，
 * 拿到的才是真正生效的 `rgb(...)`。
 */
export function resolveColor(token: string): string {
  if (typeof document === "undefined") return ""
  const probe = document.createElement("span")
  probe.setAttribute("aria-hidden", "true")
  probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none"
  probe.style.backgroundColor = `var(${token})`
  document.body.append(probe)
  const value = getComputedStyle(probe).backgroundColor
  probe.remove()
  if (!value || value === "rgba(0, 0, 0, 0)" || value === "transparent") return ""
  return value
}

/** `rgb(255 255 255 / 0.7)` 或 `#fff` → `#ffffff`，给原生取色器用。 */
export function toHex(color: string): string {
  const value = color.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)
  if (hex) {
    const raw = hex[1]
    return `#${raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw}`.toLowerCase()
  }
  const rgb = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(value)
  if (!rgb) return "#000000"
  const toByte = (input: string) =>
    Math.max(0, Math.min(255, Math.round(Number.parseFloat(input))))
      .toString(16)
      .padStart(2, "0")
  return `#${toByte(rgb[1])}${toByte(rgb[2])}${toByte(rgb[3])}`
}

/** 测试用：把状态和 :root 上的覆盖一起清干净。 */
export function resetTheme() {
  clearTheme()
  writeToRoot()
}
