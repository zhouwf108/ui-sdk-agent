/**
 * jsdom 没有实现 Web Animations API，而 `@ui-sdk/core` 的 presence 层在退出动画时
 * 会调用 `Element.prototype.getAnimations()`（Tabs 切换面板、Dialog 关闭都走这里）。
 * 缺了它 `animateOut` 会抛错，表现为面板不卸载、`aria-selected` 不更新。
 * 返回空列表即可 —— 测试不关心动画时长。
 */
if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = function getAnimations() {
    return []
  }
}
