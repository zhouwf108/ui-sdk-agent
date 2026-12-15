/**
 * 宿主渲染钩子。
 *
 * 这两个钩子**不是协议的一部分**：A2UI 1.0 的 `Text` 只有 `text`，`Image` / `Video` /
 * `AudioPlayer` 也没有"兜底内容"字段。渲染器不做策略（不内置 Markdown、不拿
 * `description` 猜首字母画占位图），只留两个宿主级开关，一次配置全站生效，agent 看不到。
 *
 * 返回值类型按框架实例化：Vue 是 `VNodeChild`、React 是 `ReactNode`、Solid 是 `JSX.Element`、
 * Angular 是 `TemplateRef`（模板用 `$implicit` 拿文本 / 状态）、Web Components 是 `Node | string`。
 * Svelte 直接写成带参数的 snippet（`Snippet<[string]>` / `Snippet<[A2uiMediaFallbackState]>`），
 * 不进这个泛型。
 */
import type { A2uiMediaFallbackState } from "./media"

export interface A2uiHostHooks<TRender> {
  /**
   * `Text` 的文本渲染：拿到纯文本，返回框架节点。
   *
   * 典型用法是 Markdown：`renderText: (text) => mdToVNode(text)`。
   */
  renderText?: (text: string) => TRender

  /**
   * 媒体兜底：`Image` / `Video` / `AudioPlayer` 在加载中或加载失败时调用。
   *
   * 返回非空值就替代原生媒体元素；返回 `null` / `undefined` 表示这一态不接管，
   * 仍然显示原生元素（原生失败态也保留）。
   */
  renderMediaFallback?: (state: A2uiMediaFallbackState) => TRender
}
