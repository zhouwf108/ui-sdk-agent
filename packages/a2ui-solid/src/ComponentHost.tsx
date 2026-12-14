import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { MAX_RENDER_DEPTH } from "@ui-sdk-a2ui/core"
import type { A2uiComponentDefinition, ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiDepthContext, useA2uiContext, useA2uiDepth } from "./context"
import type { A2uiNodeProps } from "./types"

/**
 * 递归下钻的唯一入口：按节点状态决定渲染、跳过还是占位。
 *
 * 注册表里没有的名字按 `unknown-type` 处理：不渲染，但保留占位，
 * 不会让兄弟节点一起失败 —— 自定义 catalog 的组件尚未注册时就是这种情况。
 *
 * `Show` 用 `keyed`：回调里拿到的是注册表定义本身，而不是 accessor。
 * Solid 2 的 `<Show>` / `<Match>` 回调体不是跟踪作用域，在回调体顶部读
 * accessor 会把值冻在首帧（开发时会报 `STRICT_READ_UNTRACKED`）。
 */
export function ComponentHost(props: A2uiNodeProps) {
  const { registry } = useA2uiContext()
  const depth = useA2uiDepth()

  return (
    <Show
      when={props.node.state === "unknown-type"}
      fallback={
        <Show
          when={depth >= MAX_RENDER_DEPTH}
          fallback={
            <Show
              when={props.node.state === "resolved" ? registry.get(props.node.type) : undefined}
              keyed
            >
              {(definition) => <ResolvedNode definition={definition} node={props.node} />}
            </Show>
          }
        >
          {/* pending / cyclic / 超深：保持占位，不打断兄弟节点 */}
          <span data-a2ui-too-deep="" hidden />
        </Show>
      }
    >
      <span data-a2ui-unknown="" data-a2ui-type={props.node.type} hidden />
    </Show>
  )
}

/** 真正渲染一个已解析的组件；单独拆出来，才能在 context 里拿深度。 */
function ResolvedNode(props: { definition: A2uiComponentDefinition; node: ComponentNode }) {
  const depth = useA2uiDepth()
  // `keyed` 的 Show 会随定义变化重建本组件，所以这里直接取构造器是安全的：
  // props 是普通值，不涉及响应式读取。
  const Component = props.definition.component as (props: A2uiNodeProps) => JSX.Element

  return (
    <A2uiDepthContext value={depth + 1}>
      <Component node={props.node} />
    </A2uiDepthContext>
  )
}
