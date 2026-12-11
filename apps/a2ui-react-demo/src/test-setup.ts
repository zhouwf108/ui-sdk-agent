/**
 * jsdom 没有实现 Web Animations API，而 @ui-sdk/react 的进出场动画会调用
 * `Element.getAnimations()`。缺了它，Tabs 切换 / 弹窗开关会抛错，
 * 表现为 aria-selected 永远是 false。返回空列表即可——测试不关心动画。
 */
if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = function getAnimations() {
    return []
  }
}
