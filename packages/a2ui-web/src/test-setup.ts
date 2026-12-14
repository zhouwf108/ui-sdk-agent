/**
 * jsdom 缺少几个浏览器 API，而 `@ui-sdk/web` 的元素在连接时就会用到它们。
 *
 * - `attachInternals()` 返回的对象没有表单方法（`setFormValue` / `setValidity`），
 *   `ui-slider` / `ui-date-input` 这类 form-associated 元素连接时会直接抛异常，
 *   整个 surface 都渲染不出来。
 * - `getAnimations()`：Tabs / Dialog 用它判断进出场动画何时结束。
 * - `matchMedia`：媒体查询驱动的默认值（`prefers-reduced-motion` 一类）会读它。
 * - `ResizeObserver` / `IntersectionObserver`：尺寸与可见性观察；jsdom 没有布局，用空实现即可。
 */
if (typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.attachInternals === "function") {
  const attachInternals = HTMLElement.prototype.attachInternals

  HTMLElement.prototype.attachInternals = function attachInternalsWithFormSupport(this: HTMLElement) {
    const internals = attachInternals.call(this) as ElementInternals & Record<string, unknown>
    const noop = () => undefined

    if (typeof internals.setFormValue !== "function") internals.setFormValue = noop
    if (typeof internals.setValidity !== "function") internals.setValidity = noop
    if (typeof internals.checkValidity !== "function") internals.checkValidity = () => true
    if (typeof internals.reportValidity !== "function") internals.reportValidity = () => true
    const writable = internals as unknown as Record<string, unknown>
    if (writable.validity === undefined) writable.validity = { valid: true }
    if (writable.willValidate === undefined) writable.willValidate = true
    if (typeof writable.validationMessage !== "string") writable.validationMessage = ""
    if (writable.states === undefined) writable.states = new Set<string>()

    return internals
  }
}

if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => []
}

if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
}

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return []
  }
}

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = NoopObserver as unknown as typeof ResizeObserver
}

if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = NoopObserver as unknown as typeof IntersectionObserver
}

/**
 * jsdom 没有实现 `CSS.escape`，而 `@ui-sdk/web` 的 Field 会给控件写入 id，
 * 表单部件的 label 查询会用到它（`label[for="..."]` 的选择器需要转义）。
 * 只做最小转义：测试里的 id 都是普通标识符。
 */
if (typeof globalThis.CSS === "undefined") {
  globalThis.CSS = {} as typeof CSS
}
if (typeof globalThis.CSS.escape !== "function") {
  globalThis.CSS.escape = (value: string) => String(value).replace(/[^a-zA-Z0-9_\u00a0-\uffff-]/g, (character) => `\\${character}`)
}
/** Dialog 打开时会用 `CSS.supports` 判断能否冻结滚动；jsdom 没有布局，返回 false 即可。 */
if (typeof globalThis.CSS.supports !== "function") {
  globalThis.CSS.supports = () => false
}
