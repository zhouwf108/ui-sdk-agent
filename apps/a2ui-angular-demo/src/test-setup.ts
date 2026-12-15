/**
 * 测试环境：打开 JIT（demo 的宿主壳层组件在测试里即时编译），并补上 jsdom 缺失的
 * Web Animations API。ui-sdk 的 Tabs / Dialog 在进出场时读 `getAnimations()`。
 */
import "@angular/compiler"
import { TestBed } from "@angular/core/testing"
import { BrowserTestingModule, platformBrowserTesting } from "@angular/platform-browser/testing"

if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => []
}

TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting())
