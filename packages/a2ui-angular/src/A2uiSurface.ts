import { Component, input, output, type Signal } from "@angular/core"
import type { A2uiAction, ComponentNode } from "@ui-sdk-a2ui/core"
import { ComponentHost } from "./ComponentHost"
import { useSurfaceActions, useSurfaceRoot } from "./reactive"

/**
 * 一个 surface 的外壳：订阅根节点，并把 action 冒泡给宿主。
 *
 * `surfaceId` 是 signal input，换 id 会重新订阅；surface 还没有根节点时渲染
 * 投影进来的内容（等价于 React 版的 `placeholder` / Vue 版的 `#placeholder` 插槽）。
 */
@Component({
  selector: "a2ui-surface",
  imports: [ComponentHost],
  template: `
    <div data-a2ui-surface [attr.data-surface-id]="surfaceId()">
      @if (root(); as node) {
        <a2ui-node [node]="node" />
      } @else {
        <ng-content />
      }
    </div>
  `,
})
export class A2uiSurface {
  readonly surfaceId = input.required<string>()
  /** 任意组件派发的 action；只要 surfaceId 匹配就回调。 */
  readonly action = output<A2uiAction>()

  protected readonly root: Signal<ComponentNode | undefined> = useSurfaceRoot(this.surfaceId)

  constructor() {
    useSurfaceActions(this.surfaceId, (action) => this.action.emit(action))
  }
}
