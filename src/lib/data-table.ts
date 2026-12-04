import { definePrimitive } from "@ui-sdk/core"

/** agent 眼里的一行：value 用来定位，label 是这一行的可读文本。 */
export type TableRowItem = {
  value: string
  label: string
}

type DataTableOptions = {
  /** 交给 agent 读的行，顺序与视觉顺序一致。只读，不参与渲染。 */
  rows?: TableRowItem[]
}

/**
 * 只读表格：把一张普通的语义化 <table> 登记给 agent。
 *
 * 用户的列表能点、能靠方向键走，所以用 user-grid；角色定义、权限矩阵这种
 * 纯参考资料没有可执行动作，只需要被读到，所以单独一个最小 primitive，
 * 免得把 grid 的 roving tabindex 硬套到不该有焦点行为的表上。
 */
export const dataTable = definePrimitive({
  name: "data-table",
  options: { rows: "value" },
  state: (_options: DataTableOptions) => ({}),
  api: (context) => ({
    agentRows: () =>
      (context.options().rows ?? []).map((row) => ({ value: row.value, label: row.label })),
  }),
  slots: (slot) => ({
    // 根就是 <table>，role 与元素本身一致；可访问名走 aria-label / aria-labelledby
    root: slot({ role: "table" }),
  }),
  agent: {
    items: (api) => (api as { agentRows: () => TableRowItem[] }).agentRows(),
  },
})
