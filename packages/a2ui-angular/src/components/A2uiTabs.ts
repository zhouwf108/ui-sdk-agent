import { Component, computed, input, signal, type InputSignal } from "@angular/core"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/angular/tabs"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { tabEntriesOf } from "@ui-sdk-a2ui/core"
import { ComponentHost } from "../ComponentHost"

/**
 * `tabs[] = { title, child }` → ui-sdk 的 Tabs 组合。
 *
 * 选中项是本地视图状态：协议里 `Tabs` 只有 `tabs[]`，没有 selected 索引，
 * 也不该为此写进 dataModel。默认第一个可见项，与官方 Lit 参考实现一致。
 *
 * 面板用 `*uiTabsPanel` 的结构形式：未选中的面板整块不在 DOM 里，
 * 因此里面的媒体、弹窗不会被提前挂载（React 版同样是懒挂载）。
 */
@Component({
  selector: "a2ui-tabs",
  imports: [A2uiAttrs, ComponentHost, Tabs, TabsList, TabsPanel, TabsTab],
  template: `
    @if (entries().length > 0) {
      <div [a2uiAttrs]="view.dataAttrs()" [style]="style()">
        <div uiTabs [value]="current()" (valueChange)="selected.set($event)">
          <div uiTabsList [a2uiAttrs]="view.ariaAttrs()">
            @for (entry of entries(); track entry.value) {
              <button uiTabsTab [value]="entry.value">{{ entry.title }}</button>
            }
          </div>
          @for (entry of entries(); track entry.value) {
            <ng-container *uiTabsPanel="entry.value">
              <a2ui-node [node]="entry.node" />
            </ng-container>
          }
        </div>
      </div>
    }
  `,
})
export class A2uiTabs {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly selected = signal<string | null>(null)

  protected readonly entries = computed(() => tabEntriesOf(this.view.values().tabs))

  protected readonly current = computed(
    () => this.entries().find((entry) => entry.value === this.selected())?.value ?? this.entries()[0]?.value ?? null,
  )

  protected readonly style = computed(() => weightStyle(this.view.weight()))
}
