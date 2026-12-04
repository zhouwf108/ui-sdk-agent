<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { computed, nextTick, ref } from "vue"
import { removeRole, roles, usersOf } from "@/data/store"
import { CAPABILITIES, type RoleDef } from "@/data/users"
import { DataTable } from "@/lib/data-table-parts"
import DeleteConfirm from "@/components/DeleteConfirm.vue"
import RoleFormDialog from "@/components/RoleFormDialog.vue"

/** 角色与权限点都来自 store：本页是角色的增删改查入口。 */
const roleRows = computed(() =>
  roles.value.map((role) => ({
    value: role.id,
    label: `${role.label} · ${role.id} · ${role.note || "没有说明"} · ${usersOf(role.id)} 位用户`,
  })),
)

/** 矩阵的行是权限点，列是角色；加一个角色就多一列。 */
const permissionRows = computed(() =>
  CAPABILITIES.map((capability) => ({
    value: capability.id,
    label: `${capability.name} · ${roles.value
      .map((role) => `${role.label}${role.grants.includes(capability.id) ? "可用" : "不可用"}`)
      .join(" · ")}`,
  })),
)

const formOpen = ref(false)
const editing = ref<RoleDef | null>(null)
const pendingDelete = ref<RoleDef | null>(null)
const notice = ref<string>()
/** 打开表单的按钮，关窗后把焦点还回去。 */
const lastTrigger = ref<HTMLElement | null>(null)

const deleteTitle = computed(() =>
  pendingDelete.value ? `删除角色「${pendingDelete.value.label}」？` : "删除角色？",
)

function openCreate(event?: MouseEvent) {
  lastTrigger.value = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null
  editing.value = null
  notice.value = undefined
  formOpen.value = true
}

function openEdit(role: RoleDef, event?: MouseEvent) {
  lastTrigger.value = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null
  editing.value = role
  formOpen.value = true
}

function onFormOpenChange(open: boolean) {
  formOpen.value = open
  if (open) return
  editing.value = null
  nextTick(() => lastTrigger.value?.focus())
}

/** 还有人在用这个角色时，先别开删除框——把原因说清楚更有用。 */
function askDelete(role: RoleDef) {
  const used = usersOf(role.id)
  if (used > 0) {
    notice.value = `「${role.label}」还有 ${used} 位用户在用，先给他们换角色再删。`
    return
  }
  notice.value = undefined
  pendingDelete.value = role
}

function onDeleteOpenChange(open: boolean) {
  if (!open) pendingDelete.value = null
}

function confirmDelete() {
  const target = pendingDelete.value
  pendingDelete.value = null
  if (!target) return
  try {
    removeRole(target.id)
    notice.value = undefined
  } catch (problem) {
    notice.value = problem instanceof Error ? problem.message : String(problem)
  }
}

const actionButton =
  "inline-flex h-7 items-center rounded-md border border-neutral-300 bg-white px-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
</script>

<template>
  <div class="bg-neutral-50 text-neutral-900">
    <div class="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">角色管理</h1>
          <p class="text-sm text-neutral-600">
            共 {{ roles.length }} 个角色。角色决定用户能做什么，权限矩阵给出当前配置。
          </p>
        </div>
        <Button
          type="button"
          class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          @click="openCreate($event)"
        >
          新增角色
        </Button>
      </header>

      <p
        v-if="notice"
        role="status"
        class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900"
      >
        {{ notice }}
      </p>

      <section
        aria-labelledby="role-definition"
        class="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm"
      >
        <h2 id="role-definition" class="border-b border-neutral-200 px-5 py-4 text-sm font-medium text-neutral-700">
          角色定义
          <span aria-hidden="true" class="ml-1.5 text-neutral-400">{{ roles.length }}</span>
        </h2>

        <DataTable
          :rows="roleRows"
          aria-labelledby="role-definition"
          class="w-full border-collapse text-left text-sm"
        >
          <caption class="sr-only">角色列表：名称、标识、说明、在用人数</caption>
          <thead>
            <tr class="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-500">
              <th scope="col" class="px-5 py-2.5 font-medium">角色</th>
              <th scope="col" class="px-5 py-2.5 font-medium">标识</th>
              <th scope="col" class="px-5 py-2.5 font-medium">说明</th>
              <th scope="col" class="px-5 py-2.5 font-medium">用户</th>
              <th scope="col" class="px-5 py-2.5 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-100">
            <tr v-for="role in roles" :key="role.id" class="align-baseline">
              <th scope="row" class="px-5 py-3 font-medium text-neutral-900">{{ role.label }}</th>
              <td class="px-5 py-3 font-mono text-xs text-neutral-500">{{ role.id }}</td>
              <td class="px-5 py-3 text-neutral-600">{{ role.note || "—" }}</td>
              <td class="px-5 py-3 text-neutral-600">{{ usersOf(role.id) }}</td>
              <td class="px-5 py-3">
                <div class="flex items-center gap-1.5">
                  <Button
                    type="button"
                    :aria-label="`编辑角色 ${role.label}`"
                    :class="actionButton"
                    @click="openEdit(role, $event)"
                  >
                    编辑
                  </Button>
                  <Button
                    type="button"
                    :aria-label="`删除角色 ${role.label}`"
                    :data-agent-confirm="`将删除角色「${role.label}」，不可撤销`"
                    :class="actionButton"
                    @click="askDelete(role)"
                  >
                    删除
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </DataTable>

        <p class="border-t border-neutral-200 bg-neutral-50/60 px-5 py-3 text-xs text-neutral-500">
          角色存在内存里（<code class="font-mono">src/data/store.ts</code>），刷新回到种子数据；
          还有用户使用的角色不能删。
        </p>
      </section>

      <section
        aria-labelledby="role-matrix"
        class="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm"
      >
        <h2 id="role-matrix" class="border-b border-neutral-200 px-5 py-4 text-sm font-medium text-neutral-700">
          权限矩阵
        </h2>

        <DataTable
          :rows="permissionRows"
          aria-labelledby="role-matrix"
          class="w-full border-collapse text-left text-sm"
        >
          <caption class="sr-only">每个角色能执行的操作</caption>
          <thead>
            <tr class="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-500">
              <th scope="col" class="px-5 py-2.5 font-medium">操作</th>
              <th
                v-for="role in roles"
                :key="role.id"
                scope="col"
                class="w-24 px-5 py-2.5 text-center font-medium"
              >
                {{ role.label }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-100">
            <tr v-for="item in CAPABILITIES" :key="item.id">
              <th scope="row" class="px-5 py-3 font-normal text-neutral-700">{{ item.name }}</th>
              <td v-for="role in roles" :key="role.id" class="px-5 py-3 text-center">
                <span
                  v-if="role.grants.includes(item.id)"
                  class="inline-flex size-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
                >
                  <span aria-hidden="true">✓</span>
                  <span class="sr-only">可用</span>
                </span>
                <span v-else class="text-neutral-400">
                  <span aria-hidden="true">—</span>
                  <span class="sr-only">不可用</span>
                </span>
              </td>
            </tr>
          </tbody>
        </DataTable>

        <p class="border-t border-neutral-200 bg-neutral-50/60 px-5 py-3 text-xs text-neutral-500">
          权限点目前只用于展示：应用里还没有登录身份，所以这些勾选不参与运行时校验。
        </p>
      </section>
    </div>

    <RoleFormDialog :open="formOpen" :role="editing" @update:open="onFormOpenChange" />

    <DeleteConfirm
      :open="pendingDelete !== null"
      :title="deleteTitle"
      detail="删除后这个角色会从矩阵里消失，操作不可撤销。"
      confirm-label="删除角色"
      @update:open="onDeleteOpenChange"
      @confirm="confirmDelete"
    />
  </div>
</template>
