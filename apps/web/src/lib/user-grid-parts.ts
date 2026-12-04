import { createParts } from "@ui-sdk/vue/primitive"
import { userGrid } from "./user-grid"

const {
  Root: UserGrid,
  Row: UserGridRow,
  Cell: UserGridCell,
} = createParts(userGrid, {
  root: "table",
  row: "tr",
  cell: "td",
})

export { UserGrid, UserGridCell, UserGridRow }
