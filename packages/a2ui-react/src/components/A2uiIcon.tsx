import { iconPathOf, isIconName } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** 内置枚举画描边路径；agent 直传的 `svgPath` 是填充式，两者不能混用同一套属性。 */
export function A2uiIcon({ node }: A2uiNodeProps) {
  const { values, attrs, ariaAttrs, weightStyle } = useA2uiNode(node)

  const path = iconPathOf(values.name)
  if (!path) return <span data-a2ui-invalid-icon="" hidden />

  const custom = !isIconName(values.name)
  /** 有可访问名时是 `img`，否则按装饰性图标对 AT 隐藏。 */
  const labelled = typeof ariaAttrs["aria-label"] === "string"

  return (
    <svg
      {...attrs}
      viewBox="0 0 24 24"
      role={labelled ? "img" : undefined}
      aria-hidden={labelled ? undefined : "true"}
      focusable="false"
      fill={custom ? "currentColor" : "none"}
      stroke={custom ? undefined : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      width="1em"
      height="1em"
      style={{ ...weightStyle, flexShrink: 0 }}
    >
      <path d={path} />
    </svg>
  )
}
