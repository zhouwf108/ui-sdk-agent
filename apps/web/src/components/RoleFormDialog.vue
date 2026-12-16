<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/vue/checkbox"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/vue/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { Input } from "@ui-sdk/vue/input"
import { useForm } from "@tanstack/vue-form"
import { computed, ref, watch } from "vue"
import { addRole, updateRole } from "@/data/store"
import { CAPABILITIES, type RoleDef } from "@/data/users"

/** 新建与编辑共用：传 role 就是编辑（标识不可改），不传就是新建。 */
const props = defineProps<{ open: boolean; role?: RoleDef | null }>()

const emit = defineEmits<{
  "update:open": [boolean]
  saved: [RoleDef]
}>()

const editing = computed(() => props.role ?? null)
const error = ref<string>()
const grants = ref<string[]>([])
const permissionsId = "role-permissions"

const form = useForm({
  defaultValues: { id: "", label: "", note: "" },
  onSubmit: ({ value }) => {
    error.value = undefined
    try {
      const saved = editing.value
        ? updateRole(editing.value.id, {
            label: value.label,
            note: value.note,
            grants: grants.value,
          })
        : addRole({ id: value.id, label: value.label, note: value.note, grants: grants.value })
      emit("saved", saved)
      emit("update:open", false)
    } catch (problem) {
      error.value = problem instanceof Error ? problem.message : String(problem)
    }
  },
})

const submitted = form.useSelector((state) => state.submissionAttempts > 0)

watch(
  () => [props.open, props.role?.id ?? "new"],
  ([open]) => {
    if (!open) return
    error.value = undefined
    grants.value = props.role ? [...props.role.grants] : []
    form.reset({
      id: props.role?.id ?? "",
      label: props.role?.label ?? "",
      note: props.role?.note ?? "",
    })
  },
  { immediate: true },
)

function messageOf(errors: unknown[]): string | undefined {
  const first = errors[0]
  if (first === undefined || first === null) return undefined
  if (typeof first === "string") return first
  if (typeof first === "object" && "message" in first) {
    return String((first as { message: unknown }).message)
  }
  return String(first)
}

type FieldLike = { state: { meta: { errors: unknown[]; isTouched: boolean } } }

function errorOf(field: FieldLike): string | undefined {
  if (!field.state.meta.isTouched && !submitted.value) return undefined
  return messageOf(field.state.meta.errors)
}

const labelValidators = {
  onBlur: ({ value }: { value: string }) => (!value.trim() ? "请输入角色名称" : undefined),
  onChange: ({ value }: { value: string }) => (!value.trim() ? "请输入角色名称" : undefined),
  onSubmit: ({ value }: { value: string }) => (!value.trim() ? "请输入角色名称" : undefined),
}

const idValidators = {
  onBlur: ({ value }: { value: string }) => idError(value),
  onChange: ({ value }: { value: string }) => idError(value),
  onSubmit: ({ value }: { value: string }) => idError(value),
}

function idError(value: string): string | undefined {
  if (!value.trim()) return "请输入标识"
  return /^[a-z][a-z0-9-]{1,23}$/.test(value)
    ? undefined
    : "小写字母开头，只含小写字母、数字和 -，2–24 位"
}
</script>

<template>
  <!-- 同 UserFormDialog：modal 依赖确认框的 bindPersistentLayer，两边要一起在。 -->
  <Dialog
    :open="open"
    modal
    :close-on-outside-press="false"
    @update:open="emit('update:open', $event)"
  >
    <DialogBackdrop />
    <DialogContent
      class="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="flex flex-col gap-1">
          <DialogTitle class="text-lg font-semibold tracking-tight">
            {{ editing ? "编辑角色" : "新增角色" }}
          </DialogTitle>
          <DialogDescription class="text-sm text-neutral-600">
            {{
              editing
                ? "改名称、说明和权限点；标识被用户引用，不能改。"
                : "角色是权限点的集合，保存后会出现在权限矩阵里。"
            }}
          </DialogDescription>
        </div>
        <DialogClose
          aria-label="关闭"
          class="-mt-2 -mr-2 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke-linecap="round" />
          </svg>
        </DialogClose>
      </div>

      <form class="mt-6 flex flex-col gap-4" @submit.prevent="form.handleSubmit()">
        <form.Field name="label" :validators="labelValidators" v-slot="{ field }">
          <Field name="label" :invalid="errorOf(field) ? true : undefined">
            <FieldLabel>角色名称</FieldLabel>
            <Input
              :value="field.state.value"
              placeholder="例如：审计员"
              class="h-9 rounded-md border-neutral-300 text-sm"
              @value-change="(value) => field.handleChange(value as string)"
              @blur="field.handleBlur()"
            />
            <FieldError v-if="errorOf(field)" match>{{ errorOf(field) }}</FieldError>
          </Field>
        </form.Field>

        <form.Field name="id" :validators="idValidators" v-slot="{ field }">
          <Field name="id" :invalid="errorOf(field) ? true : undefined">
            <FieldLabel>标识</FieldLabel>
            <Input
              :value="field.state.value"
              :disabled="!!editing"
              placeholder="例如：auditor"
              class="h-9 rounded-md border-neutral-300 font-mono text-sm"
              @value-change="(value) => field.handleChange(value as string)"
              @blur="field.handleBlur()"
            />
            <FieldDescription v-if="editing">标识是用户数据里的角色 key，建立后不可改。</FieldDescription>
            <FieldError v-else-if="errorOf(field)" match>{{ errorOf(field) }}</FieldError>
          </Field>
        </form.Field>

        <form.Field name="note" v-slot="{ field }">
          <Field name="note">
            <FieldLabel>说明</FieldLabel>
            <Input
              :value="field.state.value"
              placeholder="一句话说明这个角色能做什么"
              class="h-9 rounded-md border-neutral-300 text-sm"
              @value-change="(value) => field.handleChange(value as string)"
              @blur="field.handleBlur()"
            />
          </Field>
        </form.Field>

        <Field name="grants">
          <FieldLabel :id="`${permissionsId}-label`">权限点</FieldLabel>
          <CheckboxGroup
            :id="permissionsId"
            v-model:value="grants"
            :aria-labelledby="`${permissionsId}-label`"
            class="mt-1 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg border border-neutral-200 bg-neutral-50/60 p-3"
          >
            <label
              v-for="item in CAPABILITIES"
              :key="item.id"
              class="flex items-center gap-2.5 text-sm text-neutral-700"
            >
              <Checkbox :value="item.id" class="size-4">
                <CheckboxIndicator aria-hidden="true">
                  <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M2 6.5 4.6 9 10 3.5" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </CheckboxIndicator>
              </Checkbox>
              {{ item.name }}
            </label>
          </CheckboxGroup>
          <FieldDescription>权限点目前只用于展示，不参与运行时校验。</FieldDescription>
        </Field>

        <p
          v-if="error"
          role="alert"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {{ error }}
        </p>

        <div class="mt-2 flex justify-end gap-2">
          <DialogClose
            class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          >
            取消
          </DialogClose>
          <Button
            type="submit"
            :data-agent-confirm="
              editing ? `将保存对角色「${editing.label}」的修改` : '将新增一个角色'
            "
            class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          >
            {{ editing ? "保存修改" : "创建角色" }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
