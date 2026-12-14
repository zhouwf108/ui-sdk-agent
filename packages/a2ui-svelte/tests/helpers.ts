import { render } from "@testing-library/svelte"
import { flushSync, tick } from "svelte"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiAction, A2uiIssue, A2uiMessage, A2uiOutboundMessage } from "@ui-sdk-a2ui/core"
import A2uiStandalone from "../src/A2uiStandalone.svelte"
import { createA2ui } from "../src/install"
import type { CreateA2uiOptions } from "../src/install"

/** 事件的 DOM 更新在 Svelte 里是微任务；包一层让断言能看到最终状态。 */
export async function flush(fn?: () => void): Promise<void> {
  if (fn) flushSync(fn)
  await tick()
}

export function createSurfaceMessages(components: unknown[], dataModel: Record<string, unknown> = {}): A2uiMessage[] {
  return [
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ] as A2uiMessage[]
}

/**
 * 用发布形态同款的 `A2uiStandalone` 挂一棵 surface。
 *
 * 与 React 版的 `render(<Provider><A2uiSurface/></Provider>)` 等价：
 * `A2uiStandalone` 就是 provider + surface 的组合，测试不必再写一个 harness 组件。
 */
export async function mountSurface(
  components: unknown[],
  dataModel: Record<string, unknown> = {},
  options: CreateA2uiOptions = {},
) {
  const actions: A2uiAction[] = []
  const errors: A2uiIssue[] = []
  const outbound: A2uiOutboundMessage[] = []

  const a2ui = createA2ui({
    ...options,
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
    onOutbound: (message) => {
      outbound.push(message)
    },
  })

  const view = render(A2uiStandalone, {
    props: { store: a2ui.store, registry: a2ui.registry, surfaceId: "main" },
  })

  // 先让 `$effect` 挂上订阅，再投消息；否则首批 surface 变更没人接。
  await tick()
  await flush(() => a2ui.process(createSurfaceMessages(components, dataModel)))

  return { a2ui, view, actions, errors, outbound }
}
