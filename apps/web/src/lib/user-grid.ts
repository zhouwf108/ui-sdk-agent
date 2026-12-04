import { byCell, createGridFocus, definePrimitive, selects, type GridCell } from "@ui-sdk/core"

/** agent 眼里的行：id 用来定位，label 是这一行的可读文本。 */
export type UserGridRowItem = {
  id: string
  label: string
}

type UserGridOptions = {
  rowCount: number
  colCount: number
  /** 当前显示的行（筛选、排序之后）。只给 agent 读，不参与渲染。 */
  rows?: UserGridRowItem[]
}

export const userGrid = definePrimitive({
  name: "user-grid",
  options: { rowCount: "number", colCount: "number", rows: "value" },
  state: (_options: UserGridOptions) => ({ active: null as GridCell | null }),
  api: (context) => {
    const grid = createGridFocus(context, {
      key: "active",
      rows: () => context.options().rowCount,
      cols: () => context.options().colCount,
    })

    /**
     * 活动单元格是否还落在当前行列内。筛选、排序、增删行都会改变行数，
     * 越界的 active 没有任何单元格认领，网格会失去唯一的 tab stop。
     */
    const inRange = (cell: GridCell | null) => {
      const { rowCount, colCount } = context.options()
      return cell !== null && cell.row < rowCount && cell.col < colCount
    }

    /** 当前显示的行，顺序与网格的行号一致。 */
    const listed = () => context.options().rows ?? []

    /** agent 读到的 items：value 用行 id，label 是这一行的可读文本。 */
    const agentRows = () => listed().map((row) => ({ value: row.id, label: row.label }))

    /**
     * 定位到某一行的第一格。target 可以是行 id、完整 label，或 label 里唯一的一段文本，
     * 于是 focusRow("张三") 与 focusRow("zhang@example.com") 都能落到同一行。
     */
    const focusRow = (target: string) => {
      const rows = listed()
      const { rowCount } = context.options()
      const focusAt = (index: number) => {
        if (index >= rowCount) {
          throw new Error(`Row ${index} is past the grid's ${rowCount} rows.`)
        }
        return grid.focus({ row: index, col: 0 }, { reason: "imperative" })
      }
      const byId = rows.findIndex((row) => row.id === target)
      if (byId >= 0) {
        return focusAt(byId)
      }
      const needle = target.trim().toLowerCase()
      const hits = needle
        ? rows
            .map((row, index) => ({ index, label: row.label.toLowerCase() }))
            .filter((hit) => hit.label.includes(needle))
        : []
      if (hits.length === 1) {
        return focusAt(hits[0].index)
      }
      if (hits.length > 1) {
        throw new Error(
          `"${target}" names ${hits.length} rows: ${hits.map((hit) => rows[hit.index].label).join(", ")}. Use an id or more of the name.`,
        )
      }
      throw new Error(
        `No row "${target}" in the grid. Its rows: ${rows.map((row) => row.label).slice(0, 20).join(", ") || "none"}.`,
      )
    }

    return {
      grid,
      inRange,
      agentRows,
      focusRow,
      focusCell: (cell: GridCell) => grid.focus(cell, { reason: "imperative" }),
      /** 数据变化后把越界的活动单元格收回第一格。 */
      ensureActive: () => {
        if (!inRange(context.store.get().active)) {
          context.store.set({ active: { row: 0, col: 0 } })
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: { none: "Focus stays on a cell, whose keydown moves it." },
    }),
    row: slot({
      role: "row",
    }),
    cell: slot<GridCell & { id: string }>({
      props: { id: "string", row: "number", col: "number" },
      role: "gridcell",
      focus: "roving",
      selects: selects({ active: byCell }),
      keys: [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "mod+Home",
        "mod+End",
        "PageUp",
        "PageDown",
      ],
      attrs: (state, { props, api }) => ({
        // 越界时把 tab stop 交给第一格，保证网格永远有一个可 Tab 进入的落点。
        tabindex: api.inRange(state.active)
          ? api.grid.tabIndex(state, props)
          : props.row === 0 && props.col === 0
            ? "0"
            : "-1",
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.ensureActive()
          api.grid.keydown(event as KeyboardEvent)
        },
        pointerdown: (event, { api, props }) => {
          api.grid.focus(props, { reason: "item-press", event })
        },
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
  }),
  agent: { actions: ["focusCell", "focusRow"], items: (api) => api.agentRows() },
})
