import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiAction, A2uiIssue, A2uiMessage, A2uiOutboundMessage } from "@ui-sdk-a2ui/core"
import { createA2ui } from "./index"
import type { A2uiRenderer, CreateA2uiOptions } from "./index"

/**
 * 测试用的最小挂载工具。
 *
 * 只给测试用（`tsconfig.build.json` 把它排除在声明产物之外）：把「建渲染器 → 挂 surface →
 * 投递 createSurface」这三步合成一次调用，并替测试收集 action / error / outbound。
 */

export type NodeJson = Record<string, unknown>

export function surfaceMessages(
  components: readonly NodeJson[],
  dataModel: Record<string, unknown> = {},
  surfaceId = "main",
): A2uiMessage[] {
  return [
    {
      version: "1.0",
      createSurface: { surfaceId, catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ] as A2uiMessage[]
}

export interface MountedSurface {
  a2ui: A2uiRenderer
  target: HTMLElement
  surface(): HTMLElement | null
  actions: A2uiAction[]
  errors: A2uiIssue[]
  outbound: A2uiOutboundMessage[]
  unmount(): void
}

export function mountSurface(
  components: readonly NodeJson[],
  dataModel: Record<string, unknown> = {},
  options: CreateA2uiOptions = {},
  surfaceId = "main",
): MountedSurface {
  const actions: A2uiAction[] = []
  const errors: A2uiIssue[] = []
  const outbound: A2uiOutboundMessage[] = []

  const a2ui = createA2ui({
    ...options,
    onAction(action) {
      actions.push(action)
      options.onAction?.(action)
    },
    onError(issue) {
      errors.push(issue)
      options.onError?.(issue)
    },
    onOutbound(message) {
      outbound.push(message)
      options.onOutbound?.(message)
    },
  })

  const target = document.createElement("div")
  document.body.append(target)
  const unmount = a2ui.mount(surfaceId, target)
  a2ui.process(surfaceMessages(components, dataModel, surfaceId))

  return {
    a2ui,
    target,
    surface: () => target.querySelector<HTMLElement>("[data-a2ui-surface]"),
    actions,
    errors,
    outbound,
    unmount,
  }
}

export function destroySurface(mounted: MountedSurface): void {
  mounted.unmount()
  mounted.a2ui.store.dispose()
  mounted.target.remove()
}

/** 让上游元素的微任务 / 动画帧回调跑完（Tabs、Dialog 的更新不在同步栈里）。 */
export async function flush(times = 3): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
}

/**
 * 写原生 `input` / `textarea` 的值并触发 `input` 事件。
 *
 * 直接给 `element.value = ...` 在受控组件里会被当成“已同步”而不再派发事件；
 * 走原型上的 setter 才是真正的“用户键入”。
 */
export function typeInto(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value")
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event("input", { bubbles: true }))
}

export function click(element: Element): void {
  ;(element as HTMLElement).click()
}
