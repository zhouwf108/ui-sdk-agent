<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { Field, FieldLabel } from "@ui-sdk/vue/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/vue/select"
import {
  FlexRender,
  columnFilteringFeature,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_equals,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
} from "@tanstack/vue-table"
import { computed, nextTick, ref, watch } from "vue"
import { removeUser, roleLabel, roleOptions, roles, users } from "@/data/store"
import type { Role, User } from "@/data/users"
import { UserGrid, UserGridCell, UserGridRow } from "@/lib/user-grid-parts"
import DeleteConfirm from "./DeleteConfirm.vue"
import UserFormDialog from "./UserFormDialog.vue"

/**
 * TanStack Table v9：功能必须显式登记，没登记的 API 不存在；
 * 行模型（排序 / 筛选）也要单独登记，否则 state 变了行不变。
 * 链式顺序：先筛选，再排序。
 */
const features = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { equals: filterFn_equals },
  sortFns: { text: sortFn_text },
})

/** 操作列没有 accessor，只渲染按钮；排序和筛选都不该作用在它身上。 */
const columns: ColumnDef<typeof features, User>[] = [
  { accessorKey: "name", header: "姓名", sortFn: "text", enableColumnFilter: false },
  { accessorKey: "email", header: "邮箱", sortFn: "text", enableColumnFilter: false },
  // 角色是枚举，等值匹配即可（equals 来自上面登记的 filterFns）
  { accessorKey: "role", header: "角色", sortFn: "text", filterFn: "equals" },
  { accessorKey: "active", header: "状态", enableSorting: false, enableColumnFilter: false },
  { id: "actions", header: "操作", enableSorting: false, enableColumnFilter: false },
]

const sorting = ref<SortingState>([])
const columnFilters = ref<ColumnFiltersState>([])

const table = useTable({
  features,
  columns,
  // 传 ref 而不是 .value，useTable 会在数据变化时同步
  data: users,
  state: computed(() => ({ sorting: sorting.value, columnFilters: columnFilters.value })),
  onSortingChange: (updater) => {
    sorting.value = typeof updater === "function" ? updater(sorting.value) : updater
  },
  onColumnFiltersChange: (updater) => {
    columnFilters.value = typeof updater === "function" ? updater(columnFilters.value) : updater
  },
})

/** 排序 + 筛选之后的结果；网格的 row-count 直接跟着它走。 */
const rows = computed(() => table.getRowModel().rows)

const roleFilter = ref<string>("all")
const filterItems = computed(() => [{ value: "all", label: "全部角色" }, ...roleOptions.value])

watch(roleFilter, (value) => {
  table.setColumnFilters(value === "all" ? [] : [{ id: "role", value }])
})

/** 角色被删掉之后，筛选里可能还留着一个不存在的 id，退回"全部"。 */
watch(roleOptions, (options) => {
  if (roleFilter.value !== "all" && !options.some((item) => item.value === roleFilter.value)) {
    roleFilter.value = "all"
  }
})

/** 给 agent 的行清单：id 用于精确定位，label 拼出可读、可搜索的一行文本。 */
const agentRowItems = computed(() =>
  rows.value.map((row) => ({
    id: row.original.id,
    label: `${row.original.name} · ${row.original.email} · ${roleLabel(row.original.role)} · ${
      row.original.active ? "已启用" : "已停用"
    }`,
  })),
)

const filterTitle = computed(() =>
  roleFilter.value === "all" ? "全部用户" : roleLabel(roleFilter.value as Role),
)

const badgeTones = [
  "bg-violet-100 text-violet-700",
  "bg-sky-100 text-sky-700",
  "bg-amber-100 text-amber-700",
  "bg-emerald-100 text-emerald-700",
  "bg-rose-100 text-rose-700",
]

/** 角色是动态的，颜色按它在角色表里的位置轮换，不认识的角色（被删掉的）走灰底。 */
function badgeOf(role: Role): string {
  const at = roles.value.findIndex((item) => item.id === role)
  return at < 0 ? "bg-neutral-100 text-neutral-600" : badgeTones[at % badgeTones.length]
}

const columnWidth: Record<string, string> = {
  name: "w-[22%]",
  email: "w-[30%]",
  role: "w-[16%]",
  active: "w-[16%]",
  actions: "w-[16%]",
}

const cellClass =
  "px-4 py-3 text-sm text-neutral-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-900 data-active:bg-neutral-100"

/* ------------------------------ 行内操作与弹窗 ------------------------------ */

/** 当前聚焦的行：操作列的按钮只在它所在行可 Tab 到，其余行 tabindex=-1。 */
const activeRow = ref(0)

const formOpen = ref(false)
const editing = ref<User | null>(null)
/** 打开表单的那个按钮：关窗后把焦点还回去，别让人掉到页面顶部。 */
const lastTrigger = ref<HTMLElement | null>(null)

const pendingDelete = ref<User | null>(null)

const deleteTitle = computed(() =>
  pendingDelete.value ? `删除用户「${pendingDelete.value.name}」？` : "删除用户？",
)

function onDeleteOpenChange(open: boolean) {
  if (!open) pendingDelete.value = null
}

function openCreate(event?: MouseEvent) {
  lastTrigger.value = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null
  editing.value = null
  formOpen.value = true
}

function openEdit(user: User, event?: MouseEvent) {
  lastTrigger.value = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null
  editing.value = user
  formOpen.value = true
}

function onFormOpenChange(open: boolean) {
  formOpen.value = open
  if (open) return
  editing.value = null
  // 等对话框收完焦点再还回去，否则会被焦点陷阱抢走。
  nextTick(() => lastTrigger.value?.focus())
}

function confirmDelete() {
  const target = pendingDelete.value
  pendingDelete.value = null
  if (!target) return
  removeUser(target.id)
  // 删掉的那行按钮会一起消失，焦点得有个新落点。
  // 用位置 id 会随排序/筛选改名（id 就是 part key），所以按 slot 取第一格。
  nextTick(() => document.querySelector<HTMLElement>('[data-slot="user-grid-cell"]')?.focus())
}

function sortDirection(column: { getIsSorted: () => false | "asc" | "desc" }) {
  const sorted = column.getIsSorted()
  return sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
}

function sortMark(column: { getIsSorted: () => false | "asc" | "desc" }) {
  const sorted = column.getIsSorted()
  return sorted === "asc" ? "↑" : sorted === "desc" ? "↓" : "↕"
}

function sortBy(
  column: { getToggleSortingHandler: () => undefined | ((event: unknown) => void) },
  event: Event,
) {
  column.getToggleSortingHandler()?.(event)
}

const buttonClass =
  "inline-flex h-7 items-center rounded-md border border-neutral-300 bg-white px-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
</script>

<template>
  <div class="bg-neutral-50 text-neutral-900">
    <div class="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">用户管理</h1>
          <p class="text-sm text-neutral-600">
            共 {{ users.length }} 位用户，可按角色筛选、按列排序，或在行内编辑与删除。
          </p>
        </div>

        <Field name="role-filter" class="w-56">
          <FieldLabel>角色筛选</FieldLabel>
          <Select v-model:value="roleFilter" :items="filterItems">
            <SelectTrigger class="h-9 w-full justify-between rounded-md border-neutral-300 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent class="rounded-md border-neutral-200">
              <SelectItem v-for="item in filterItems" :key="item.value" :value="item.value">
                {{ item.label }}
                <SelectItemIndicator />
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </header>

      <section class="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4">
          <h2 class="text-sm font-medium text-neutral-700">
            {{ filterTitle }}
            <span aria-hidden="true" class="ml-1.5 text-neutral-400">{{ rows.length }}</span>
          </h2>
          <Button
            type="button"
            class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
            @click="openCreate($event)"
          >
            新增用户
          </Button>
        </div>

        <UserGrid
          :row-count="rows.length"
          :col-count="columns.length"
          :rows="agentRowItems"
          aria-label="用户列表"
          aria-describedby="grid-hint"
          class="w-full border-collapse text-left"
        >
          <caption class="sr-only">用户列表，可用方向键在单元格之间移动</caption>
          <thead>
            <tr
              v-for="headerGroup in table.getHeaderGroups()"
              :key="headerGroup.id"
              class="bg-neutral-50"
            >
              <th
                v-for="header in headerGroup.headers"
                :key="header.id"
                scope="col"
                :aria-sort="header.column.getCanSort() ? sortDirection(header.column) : undefined"
                class="px-4 py-3 text-xs font-medium tracking-wider text-neutral-500 uppercase"
                :class="columnWidth[header.column.id]"
              >
                <button
                  v-if="header.column.getCanSort()"
                  type="button"
                  class="inline-flex items-center gap-1 rounded-sm text-xs font-medium tracking-wider uppercase hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
                  @click="sortBy(header.column, $event)"
                >
                  <FlexRender :header="header" />
                  <span
                    aria-hidden="true"
                    class="text-[0.625rem]"
                    :class="header.column.getIsSorted() ? 'text-neutral-900' : 'text-neutral-400'"
                  >
                    {{ sortMark(header.column) }}
                  </span>
                </button>
                <FlexRender v-else :header="header" />
              </th>
            </tr>
          </thead>
          <tbody>
            <UserGridRow
              v-for="(tableRow, rowIndex) in rows"
              :key="tableRow.id"
              class="border-t border-neutral-200 hover:bg-neutral-50/70"
            >
              <UserGridCell
                v-for="(cell, col) in tableRow.getAllCells()"
                :key="cell.id"
                :id="`user-grid-${tableRow.id}-${cell.column.id}`"
                :row="rowIndex"
                :col="col"
                :class="cellClass"
                @focus="activeRow = rowIndex"
              >
                <template v-if="cell.column.id === 'name'">
                  <span class="font-medium text-neutral-900">{{ tableRow.original.name }}</span>
                </template>
                <template v-else-if="cell.column.id === 'email'">
                  <span class="text-neutral-600">{{ tableRow.original.email }}</span>
                </template>
                <template v-else-if="cell.column.id === 'role'">
                  <span
                    class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="badgeOf(tableRow.original.role)"
                  >
                    {{ roleLabel(tableRow.original.role) }}
                  </span>
                </template>
                <template v-else-if="cell.column.id === 'active'">
                  <span
                    class="inline-flex items-center gap-1.5"
                    :class="tableRow.original.active ? 'text-emerald-700' : 'text-neutral-500'"
                  >
                    <span
                      aria-hidden="true"
                      class="size-1.5 rounded-full"
                      :class="tableRow.original.active ? 'bg-emerald-600' : 'bg-neutral-400'"
                    />
                    {{ tableRow.original.active ? "已启用" : "已停用" }}
                  </span>
                </template>
                <template v-else>
                  <!--
                    网格只有一个 tab stop（活动单元格）。按钮只在"当前行就是活动行"时
                    进入 Tab 序，其它行 tabindex=-1，箭头键走过去也不会多出十个 tab。
                  -->
                  <div class="flex items-center gap-1.5">
                    <Button
                      type="button"
                      :tabindex="activeRow === rowIndex ? 0 : -1"
                      :aria-label="`编辑 ${tableRow.original.name}`"
                      :class="buttonClass"
                      @click="openEdit(tableRow.original, $event)"
                    >
                      编辑
                    </Button>
                    <Button
                      type="button"
                      :tabindex="activeRow === rowIndex ? 0 : -1"
                      :aria-label="`删除 ${tableRow.original.name}`"
                      :data-agent-confirm="`将删除用户「${tableRow.original.name}」，不可撤销`"
                      :class="buttonClass"
                      @click="pendingDelete = tableRow.original"
                    >
                      删除
                    </Button>
                  </div>
                </template>
              </UserGridCell>
            </UserGridRow>

            <tr v-if="!rows.length">
              <td :colspan="columns.length" class="px-4 py-12 text-center text-sm text-neutral-500">
                没有匹配的用户
              </td>
            </tr>
          </tbody>
        </UserGrid>

        <p id="grid-hint" class="border-t border-neutral-200 bg-neutral-50/60 px-5 py-3 text-xs text-neutral-500">
          选中单元格后用方向键移动，Home / End 到行首行尾，Ctrl + Home / End 到四角；表头的排序按钮不在网格内。
          操作列的两颗按钮只属于当前行，Tab 一次就能到。
        </p>
      </section>
    </div>

    <UserFormDialog :open="formOpen" :user="editing" @update:open="onFormOpenChange" />

    <DeleteConfirm
      :open="pendingDelete !== null"
      :title="deleteTitle"
      detail="删除后这个人会从列表里消失，操作不可撤销。"
      confirm-label="删除用户"
      @update:open="onDeleteOpenChange"
      @confirm="confirmDelete"
    />
  </div>
</template>
