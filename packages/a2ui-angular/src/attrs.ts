import { Directive, ElementRef, effect, inject, input, type OnInit } from "@angular/core"

/**
 * 把一份 `{ 属性名: 值 }` 落到宿主元素上。
 *
 * A2UI 的 `@accessibility` 会产出 `aria-label` / `aria-description` / `aria-live` /
 * `aria-hidden` 这些**名字由数据决定**的属性，模板里没法逐个写死。这里用一个
 * 极小的属性差分指令：新记录里没有的键会被移除，值没变就不碰 DOM。
 *
 * 首帧在 `ngOnInit` 里同步写一次（SSR 只跑这一条路径，effect 在服务端不会执行），
 * 之后由 `effect()` 跟随 signal 更新。
 */
@Directive({ selector: "[a2uiAttrs]" })
export class A2uiAttrs implements OnInit {
  /** 要写到宿主元素上的属性；`null` / `undefined` 表示没有。 */
  readonly a2uiAttrs = input<Record<string, string> | null>(null)

  readonly #element = inject<ElementRef<Element>>(ElementRef).nativeElement
  #applied: readonly string[] = []

  constructor() {
    effect(() => this.#write(this.a2uiAttrs()))
  }

  ngOnInit(): void {
    this.#write(this.a2uiAttrs())
  }

  #write(attrs: Record<string, string> | null): void {
    const next = attrs ?? {}
    for (const [name, value] of Object.entries(next)) {
      if (this.#element.getAttribute(name) !== value) this.#element.setAttribute(name, value)
    }
    for (const name of this.#applied) {
      if (!(name in next)) this.#element.removeAttribute(name)
    }
    this.#applied = Object.keys(next)
  }
}
