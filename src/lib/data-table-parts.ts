import { createParts } from "@ui-sdk/vue/primitive"
import { dataTable } from "./data-table"

const { Root: DataTable } = createParts(dataTable, {
  root: "table",
})

export { DataTable }
