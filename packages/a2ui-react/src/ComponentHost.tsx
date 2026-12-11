import type { ComponentType } from "react"
import { MAX_RENDER_DEPTH } from "@ui-sdk-a2ui/core"
import { A2uiDepthContext, useA2uiContext, useA2uiDepth } from "./context"
import type { A2uiNodeProps } from "./types"

/**
 * 递归下钻的唯一入口：按节点状态决定渲染、跳过还是占位。
 *
 * 注册表里没有的名字按 `unknown-type` 处理：不渲染，但保留占位，
 * 不会让兄弟节点一起失败 —— 自定义 catalog 的组件尚未注册时就是这种情况。
 */
export function ComponentHost({ node }: A2uiNodeProps) {
  const { registry } = useA2uiContext()
  const depth = useA2uiDepth()

  if (node.state === "unknown-type") {
    return <span data-a2ui-unknown="" data-a2ui-type={node.type} hidden />
  }
  // pending / cyclic / 超深：保持占位，不打断兄弟节点
  if (depth >= MAX_RENDER_DEPTH) return <span data-a2ui-too-deep="" hidden />

  const definition = node.state === "resolved" ? registry.get(node.type) : undefined
  if (!definition) return null

  const Component = definition.component as ComponentType<A2uiNodeProps>
  return (
    <A2uiDepthContext.Provider value={depth + 1}>
      <Component node={node} />
    </A2uiDepthContext.Provider>
  )
}
