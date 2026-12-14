/**
 * 测试环境的两件事：打开 JIT、补 jsdom 缺失的 Web Animations API。
 *
 * 源码里的组件靠 `@Component` 装饰器 + 模板字符串描述，没有 `ɵcmp`；
 * 运行时由 `@angular/compiler` 即时编译（`ngc` 只在 build 时做 AOT）。
 * 因此测试必须先加载编译器。
 *
 * jsdom 没有 `getAnimations()`，ui-sdk 的 Tabs / Dialog 会在进出场时读它；
 * 返回空数组等于「没有动画」，presence 立刻认为已结束。
 */
import "@angular/compiler"
import { TestBed } from "@angular/core/testing"
import { BrowserTestingModule, platformBrowserTesting } from "@angular/platform-browser/testing"

if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => []
}

TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting())
