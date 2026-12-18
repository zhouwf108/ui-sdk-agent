import { invalidFieldStyle } from "@ui-sdk-a2ui/core"
import type { A2uiStyle } from "./types"

/**
 * 最小的 DOM 工具层。
 *
 * 这里只做三件事：把 A2UI 的样式对象写成内联样式、把 `data-a2ui-*` / `aria-*`
 * 同步到元素上、把 `instanceId` 这种“不稳定但同一节点内稳定”的值当渲染键。
 * 没有虚拟 DOM，也没有 diff —— 每个组件在自己的 `watch()` 里整块重算，
 * 因为重算的只有它自己的那一小段 DOM。
 */

/** 内联样式对象 → 可读的 `style` 文本（测试与调试用，例如断言 `flex-grow: 1`）。 */
export function styleOf(style: A2uiStyle | undefined): string | undefined {
  if (!style) return undefined
  const parts: string[] = []
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null || value === "") continue
    const property = key.startsWith("--") ? key : key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    parts.push(`${property}: ${value}`)
  }
  return parts.length > 0 ? parts.join("; ") : undefined
}

/**
 * 整体重写元素的内联样式。
 *
 * 不做增量：组件的根元素由本包创建，样式只来自 A2UI 属性映射；
 * 增量删除反而会留下上一次的属性（例如 `weight` 从 1 变成没有）。
 */
export function applyStyle(el: Element, style: A2uiStyle | undefined): void {
  const target = (el as HTMLElement).style
  if (!target) return
  el.removeAttribute("style")
  if (!style) return
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null || value === "") continue
    if (key.startsWith("--")) target.setProperty(key, String(value))
    else target.setProperty(key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), String(value))
  }
}

/**
 * 上一次由本函数写到元素上的属性名。
 *
 * 只回收自己写过的属性：`ui-field` 会把 `aria-labelledby` / `aria-invalid` 写到它找到的
 * 第一个控件上，如果这里按命名空间整体清扫，就会把上游刚接好的可访问名一起删掉。
 */
const writtenAttrs = new WeakMap<Element, readonly string[]>()

/**
 * 同步 `data-a2ui-*` 与 `aria-*`。
 *
 * 只管理这两类属性：`src`、`placeholder` 这类原生属性由组件自己写，
 * 而客户端的 `class` / `id` 留给宿主。上一次有、这一次没有的属性会被移除，
 * 否则 `weight` 消失后界面还会保留旧的对齐方式。
 */
export function applyAttrs(el: Element, attrs: Record<string, string | undefined>): void {
  const previous = writtenAttrs.get(el) ?? []
  for (const name of previous) {
    if (!Object.prototype.hasOwnProperty.call(attrs, name)) el.removeAttribute(name)
  }
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined) el.removeAttribute(name)
    else if (el.getAttribute(name) !== value) el.setAttribute(name, value)
  }
  writtenAttrs.set(el, Object.keys(attrs))
}

/**
 * 只补几条样式，不动元素上已有的内联样式。
 *
 * 上游部件（`ui-slider-track` 之类）会自己写 `style`（position / touch-action），
 * 这里只补最小可操作几何，不重写整个 `style` 属性。
 */
export function mergeStyle(el: Element, style: A2uiStyle): void {
  const target = (el as HTMLElement).style
  if (!target) return
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null || value === "") continue
    const property = key.startsWith("--") ? key : key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    target.setProperty(property, String(value))
  }
}

/**
 * invalid 时的红边与淡红环。
 *
 * 底座只给裸 `input` / `textarea` 写了 `[data-invalid]`；数字框、日期 / 时间 / 密码这类
 * “盒子包零件”的控件由 `invalidFieldStyle()` 补。这里负责把它写到元素上，并在校验
 * 通过后连内联值一起撤掉 —— 否则红边会留在已经合法的字段上。
 */
export function applyInvalidStyle(el: Element | null | undefined, invalid: true | undefined): void {
  const target = (el as HTMLElement | null | undefined)?.style ? (el as HTMLElement) : null
  if (!target) return
  target.style.removeProperty("border-color")
  target.style.removeProperty("outline-color")
  const style = invalidFieldStyle(invalid)
  if (style) mergeStyle(target, style)
}

/** 创建元素；属性与子节点一次给齐，避免“先插入再补属性”的中间态。 */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: readonly (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
  if (children.length > 0) el.append(...children)
  return el
}

/** 自定义元素（`<ui-*>`）的创建：`createElement` 只认原生 tag 的映射表。 */
export function uiElement<E extends HTMLElement = HTMLElement>(
  tag: string,
  attrs: Record<string, string> = {},
  children: readonly (Node | string)[] = [],
): E {
  const el = document.createElement(tag) as E
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
  if (children.length > 0) el.append(...children)
  return el
}

/** 隐藏元素并保持可查询（`hidden` 用属性而不是 `display`，宿主还能用 CSS 覆盖）。 */
export function setHidden(el: Element, hidden: boolean): void {
  if (hidden) el.setAttribute("hidden", "")
  else el.removeAttribute("hidden")
}

export function isHidden(el: Element): boolean {
  return el.hasAttribute("hidden")
}

/**
 * 错误提示槽：元素常驻，只切文案与可见性。
 *
 * 这里不用 `hidden`：那个属性会把高度折成 0，`@checks` 实时求值时字段会跳一行，
 * 同一行里用了 `align: center` 的邻居也会跟着重新居中。槽的高度由
 * `errorSlotStyle()` 的 `min-height` 撑住，`visibility` 不参与布局。
 */
export function setErrorMessage(el: HTMLElement, message: string): void {
  el.textContent = message
  el.style.visibility = message ? "" : "hidden"
}

/** `unknown` → 字符串；`null` / `undefined` → 空串。 */
export function textOf(value: unknown): string {
  if (value == null) return ""
  return typeof value === "string" ? value : String(value)
}
