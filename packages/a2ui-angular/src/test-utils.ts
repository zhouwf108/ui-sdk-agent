import { provideZonelessChangeDetection } from "@angular/core"
import { TestBed, type ComponentFixture } from "@angular/core/testing"
import type { A2uiAction, A2uiOutboundMessage, A2uiIssue, A2uiMessage } from "@ui-sdk-a2ui/core"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import {
  A2uiSurface,
  createA2ui,
  provideA2ui,
  type CreateA2uiOptions,
  type A2uiRenderer,
} from "../dist/index.js"

export interface MountOptions extends CreateA2uiOptions {
  surfaceId?: string
}

export interface Mounted {
  renderer: A2uiRenderer
  fixture: ComponentFixture<A2uiSurface>
  actions: A2uiAction[]
  errors: A2uiIssue[]
  outbound: A2uiOutboundMessage[]
  /** 连续跑几帧变更检测；动态创建的组件需要多一帧才会出现。 */
  flush(): void
}

/**
 * 用真实的 `@ui-sdk/angular` 部件渲染一个 surface。
 *
 * 组件来自 `dist`（AOT 产物）而不是 `src`：这样测试验证的就是实际发布的代码，
 * 也与 demo 消费者测试走同一条路径；`@ui-sdk-a2ui/core` 仍由 vitest 别名指向源码。
 */
export function mountSurface(
  components: unknown[],
  dataModel: Record<string, unknown> = {},
  options: MountOptions = {},
): Mounted {
  const actions: A2uiAction[] = []
  const errors: A2uiIssue[] = []
  const outbound: A2uiOutboundMessage[] = []
  const { surfaceId = "main", ...createOptions } = options

  const renderer = createA2ui({
    ...createOptions,
    onAction: (action) => {
      actions.push(action)
      createOptions.onAction?.(action)
    },
    onError: (issue) => {
      errors.push(issue)
      createOptions.onError?.(issue)
    },
    onOutbound: (message) => {
      outbound.push(message)
      return createOptions.onOutbound?.(message)
    },
  })

  TestBed.configureTestingModule({
    imports: [A2uiSurface],
    providers: [provideA2ui(renderer), provideZonelessChangeDetection()],
  })

  const fixture = TestBed.createComponent(A2uiSurface)
  fixture.componentRef.setInput("surfaceId", surfaceId)

  renderer.process([
    {
      version: "1.0",
      createSurface: {
        surfaceId,
        catalogId: UI_SDK_CATALOG_ID,
        dataModel,
        components,
      },
    },
  ] as A2uiMessage[])

  const flush = () => {
    // 第一帧建出 ComponentHost，effect 在帧尾创建真实组件，第二帧才把它渲染出来。
    fixture.detectChanges()
    fixture.detectChanges()
    fixture.detectChanges()
  }
  flush()

  return { renderer, fixture, actions, errors, outbound, flush }
}

/** 原生 click；Angular 的输出与 ui-sdk 的 primitive 都监听 DOM 事件。 */
export function click(element: Element): void {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
}

/** 模拟用户输入；ui-sdk 的受控输入监听 `input` 事件。 */
export function typeInto(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  element.value = value
  element.dispatchEvent(new Event("input", { bubbles: true }))
}

export function byComponent(root: ParentNode, name: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-a2ui-component="${name}"]`)
}

export function allByComponent(root: ParentNode, name: string): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(`[data-a2ui-component="${name}"]`)]
}
