import {
  Component,
  DestroyRef,
  EnvironmentInjector,
  Injectable,
  createEnvironmentInjector,
  effect,
  inject,
  input,
  viewChild,
  ViewContainerRef,
  type InputSignal,
  type Signal,
  type Type,
} from "@angular/core"
import { MAX_RENDER_DEPTH, type ComponentNode } from "@ui-sdk-a2ui/core"
import { A2UI_DEPTH, injectA2uiContext } from "./context"

/**
 * 按深度缓存的环境注入器。
 *
 * 递归下钻要告诉下一层"你在第几层"，但不想为每个节点建一个注入器。
 * 深度上限是 `MAX_RENDER_DEPTH`，所以最多只会有这么多个注入器。
 */
@Injectable({ providedIn: "root" })
export class A2uiDepthInjectors {
  readonly #root = inject(EnvironmentInjector)
  readonly #injectors = new Map<number, EnvironmentInjector>()

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const injector of this.#injectors.values()) injector.destroy()
      this.#injectors.clear()
    })
  }

  /** 第 `depth` 层的注入器；`inject(A2UI_DEPTH)` 在它下面返回 `depth`。 */
  at(depth: number): EnvironmentInjector {
    const cached = this.#injectors.get(depth)
    if (cached) return cached
    const created = createEnvironmentInjector([{ provide: A2UI_DEPTH, useValue: depth }], this.#root)
    this.#injectors.set(depth, created)
    return created
  }
}

/**
 * 递归下钻的唯一入口：按节点状态决定渲染、跳过还是占位。
 *
 * 注册表里没有的名字按 `unknown-type` 处理：不渲染，但保留占位，
 * 不会让兄弟节点一起失败 —— 自定义 catalog 的组件尚未注册时就是这种情况。
 *
 * 真正的组件实例由 `ViewContainerRef.createComponent` 创建（AOT 产物里是真实组件，
 * 不是 `innerHTML` 拼出来的 DOM），因此 `data-a2ui-*`、`aria-*` 与 ui-sdk 部件行为
 * 都和手写的 Angular 页面一致。
 */
@Component({
  selector: "a2ui-node",
  template: `
    @if (node().state === "unknown-type") {
      <span data-a2ui-unknown [attr.data-a2ui-type]="node().type" hidden></span>
    } @else if (tooDeep) {
      <span data-a2ui-too-deep hidden></span>
    } @else {
      <ng-container #anchor></ng-container>
    }
  `,
})
export class ComponentHost {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  /** 当前层深度，由上一层的 `A2uiDepthInjectors` 提供。 */
  readonly depth: number = inject(A2UI_DEPTH, { optional: true }) ?? 0

  readonly #context = injectA2uiContext()
  readonly #depths = inject(A2uiDepthInjectors)
  /** `ViewContainerRef` 必须挂在非 ES private 字段上（ngc 的 viewChild 限制）。 */
  protected readonly anchor: Signal<ViewContainerRef | undefined> = viewChild("anchor", { read: ViewContainerRef })

  /** pending / cyclic / 超深：保持占位，不打断兄弟节点。 */
  protected readonly tooDeep = this.depth >= MAX_RENDER_DEPTH

  constructor() {
    effect(() => {
      const target = this.node()
      const container = this.anchor()
      if (!container) return

      container.clear()
      if (this.tooDeep || target.state !== "resolved") return

      const definition = this.#context.registry.get(target.type)
      if (!definition) return

      const componentRef = container.createComponent(definition.component as Type<unknown>, {
        environmentInjector: this.#depths.at(this.depth + 1),
      })
      componentRef.setInput("node", target)
    })
  }
}
