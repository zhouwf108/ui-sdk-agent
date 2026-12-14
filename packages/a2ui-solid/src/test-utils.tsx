import { render } from "@solidjs/web"
import { flush } from "solid-js"
import { UI_SDK_CATALOG_ID, type A2uiAction, type A2uiIssue, type A2uiMessage } from "@ui-sdk-a2ui/core"
import { A2uiSurface } from "./A2uiSurface"
import { createA2ui, type CreateA2uiOptions } from "./install"

export interface MountedA2ui {
  a2ui: ReturnType<typeof createA2ui>
  host: HTMLElement
  actions: A2uiAction[]
  errors: A2uiIssue[]
  unmount(): void
}

/**
 * 客户端渲染一份 surface。
 *
 * Solid 2 的 `render()` 把首次插入排进 effect 队列，`flush()` 才会落到 DOM；
 * 之后每次 `process()` / 事件回调也一样 —— 测试里显式 flush，避免读到上一帧。
 */
export function mountSurface(
  components: unknown[],
  dataModel: Record<string, unknown> = {},
  options: Omit<CreateA2uiOptions, "onAction" | "onError"> = {},
): MountedA2ui {
  const actions: A2uiAction[] = []
  const errors: A2uiIssue[] = []
  const a2ui = createA2ui({
    ...options,
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
  })

  const host = document.createElement("div")
  document.body.appendChild(host)

  const dispose = render(
    () => (
      <a2ui.Provider>
        <A2uiSurface surfaceId="main" />
      </a2ui.Provider>
    ),
    host,
  )
  flush()

  a2ui.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ] as A2uiMessage[])
  flush()

  return {
    a2ui,
    host,
    actions,
    errors,
    unmount() {
      dispose()
      a2ui.store.dispose()
      host.remove()
    },
  }
}

/** 投递一批消息并等待 Solid 把 DOM 更新刷完。 */
export function process(store: ReturnType<typeof createA2ui>, messages: unknown): void {
  store.process(messages)
  flush()
}

/** 触发 DOM 事件并等待响应式更新落地。 */
export function fire(element: Element, type: "click" | "input" | "change" = "click"): void {
  element.dispatchEvent(new Event(type, { bubbles: true }))
  flush()
}
