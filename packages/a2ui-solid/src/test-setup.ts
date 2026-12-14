/** jsdom 缺少的浏览器能力。测试只关心 DOM 结构，不关心动画与布局。 */
if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = function getAnimations() {
    return []
  }
}
