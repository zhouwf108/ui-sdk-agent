/**
 * jsdom 没有实现 Web Animations API。
 *
 * ui-sdk 的 Tabs / Dialog 在进出场时读 `element.getAnimations()` 判断动画何时结束；
 * 缺这个方法会让更新在动画回调里抛出，界面停在半路。
 * 返回空数组等于「没有动画」：presence 立刻认为已结束，与浏览器里无动画时一致。
 */
if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => []
}
