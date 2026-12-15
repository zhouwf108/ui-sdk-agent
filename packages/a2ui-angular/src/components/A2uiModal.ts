import { Component, computed, input, signal, type InputSignal, type Signal } from "@angular/core"
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from "@ui-sdk/angular/dialog"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import { ComponentHost } from "../ComponentHost"

/**
 * ui-sdk `Dialog`；`trigger` 子树是触发器，`content` 是弹窗正文。
 *
 * 打开状态是本地视图状态：协议里 `Modal` 只有 `trigger` / `content`，没有 `open`，
 * 也不该为此往 dataModel 里塞字段。关闭交给 `Dialog` 自己的 Escape / 背景点击 / 关闭按钮。
 */
@Component({
  selector: "a2ui-modal",
  imports: [A2uiAttrs, ComponentHost, Dialog, DialogBackdrop, DialogClose, DialogContent],
  template: `
    <ng-container uiDialog [open]="open()" (openChange)="open.set($event)">
      <!--
        点 trigger 子树的任何位置都算打开：协议只写「与 trigger 交互（例如一个按钮）」，
        不保证 agent 一定用可点击部件；因此不在外层再造 role="button"。
      -->
      <span
        [a2uiAttrs]="view.dataAttrs()"
        data-a2ui-part="trigger"
        [style]="style()"
        (click)="open.set(true)"
      >
        @if (trigger(); as node) {
          <a2ui-node [node]="node" />
        }
      </span>

      <div uiDialogBackdrop></div>
      <div uiDialogContent [a2uiAttrs]="view.ariaAttrs()">
        <button uiDialogClose aria-label="Close" data-a2ui-part="close">
          <span aria-hidden="true">&times;</span>
        </button>
        @if (content(); as node) {
          <a2ui-node [node]="node" />
        }
      </div>
    </ng-container>
  `,
})
export class A2uiModal {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly open = signal(false)

  protected readonly trigger: Signal<ComponentNode | undefined> = computed(() => this.view.childOf("trigger"))
  protected readonly content: Signal<ComponentNode | undefined> = computed(() => this.view.childOf("content"))

  protected readonly style = computed(() => weightStyle(this.view.weight()))
}
