import { createMemo, Show } from "solid-js"
import { iconPathOf, isIconName } from "@ui-sdk-a2ui/core"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 内置枚举画描边路径；agent 直传的 `svgPath` 是填充式，两者不能混用同一套属性。 */
export function A2uiIcon(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const path = createMemo(() => iconPathOf(view.values().name))
  /** 内置枚举走描边，agent 直传的 `svgPath` 走填充。 */
  const outlined = createMemo(() => isIconName(view.values().name))
  /** 有可访问名时是 `img`，否则按装饰性图标对 AT 隐藏。 */
  const labelled = () => typeof view.ariaAttrs()["aria-label"] === "string"

  return (
    <Show when={path()} fallback={<span data-a2ui-invalid-icon="" hidden />}>
      {(d) => (
        <svg
          {...view.attrs()}
          viewBox="0 0 24 24"
          role={labelled() ? "img" : undefined}
          aria-hidden={labelled() ? undefined : "true"}
          fill={outlined() ? "none" : "currentColor"}
          stroke={outlined() ? "currentColor" : undefined}
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          width="1em"
          height="1em"
          style={{ ...view.weightStyle(), "flex-shrink": "0" }}
        >
          <path d={d()} />
        </svg>
      )}
    </Show>
  )
}
