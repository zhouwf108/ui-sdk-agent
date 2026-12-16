<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/vue/checkbox"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/vue/dialog"
import { Field, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { Input } from "@ui-sdk/vue/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/vue/select"
import { useForm } from "@tanstack/vue-form"
import { computed, ref, watch } from "vue"
import { addUser, roleOptions, updateUser } from "@/data/store"
import type { Role, User } from "@/data/users"

/** 新建与编辑共用一张表单：传 user 就是编辑，不传就是新建。 */
const props = defineProps<{ open: boolean; user?: User | null }>()

const emit = defineEmits<{
  "update:open": [boolean]
  saved: [User]
}>()

type Draft = { name: string; email: string; role: Role; active: boolean }

const editing = computed(() => props.user ?? null)
const error = ref<string>()

const form = useForm({
  defaultValues: { name: "", email: "", role: "", active: true } as Draft,
  onSubmit: ({ value }) => {
    error.value = undefined
    try {
      const saved = editing.value
        ? updateUser(editing.value.id, value)
        : addUser({ ...value, active: true })
      emit("saved", saved)
      emit("update:open", false)
    } catch (problem) {
      // 数据层的校验错误（邮箱重复、角色被删等）留在表单里，别关窗。
      error.value = problem instanceof Error ? problem.message : String(problem)
    }
  },
})

const submitted = form.useSelector((state) => state.submissionAttempts > 0)

/** 每次打开都从当前用户（或空表单）重新来一遍，避免上次的残留。 */
watch(
  () => [props.open, props.user?.id ?? "new"],
  ([open]) => {
    if (!open) return
    error.value = undefined
    form.reset({
      name: props.user?.name ?? "",
      email: props.user?.email ?? "",
      role: props.user?.role ?? roleOptions.value.at(-1)?.value ?? "",
      active: props.user?.active ?? true,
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

/** 提交过一次、或该字段失焦之后才显示错误，避免一打开就飘红。 */
function errorOf(field: FieldLike): string | undefined {
  if (!field.state.meta.isTouched && !submitted.value) return undefined
  return messageOf(field.state.meta.errors)
}

const nameValidators = {
  onBlur: ({ value }: { value: string }) => (!value.trim() ? "请输入姓名" : undefined),
  onChange: ({ value }: { value: string }) => (!value.trim() ? "请输入姓名" : undefined),
  onSubmit: ({ value }: { value: string }) => (!value.trim() ? "请输入姓名" : undefined),
}

const emailValidators = {
  onBlur: ({ value }: { value: string }) => emailError(value),
  onChange: ({ value }: { value: string }) => emailError(value),
  onSubmit: ({ value }: { value: string }) => emailError(value),
}

function emailError(value: string): string | undefined {
  if (!value.trim()) return "请输入邮箱"
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ? undefined : "邮箱格式不正确"
}
</script>

<template>
  <!--
    modal 与 AgentConfirmHost 里的 bindPersistentLayer 是一对：这里的 modal 给背景页面写
    [inert]，agent 的 covered 才生效（弹窗后面的按钮按不动）；确认框登记成持久层，才能浮在
    这层之上被点到。少任一边都会坏，见 docs/agent-roadmap.md。
  -->
  <Dialog
    :open="open"
    modal
    :close-on-outside-press="false"
    @update:open="emit('update:open', $event)"
  >
    <DialogBackdrop />
    <DialogContent
      class="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="flex flex-col gap-1">
          <DialogTitle class="text-lg font-semibold tracking-tight">
            {{ editing ? "编辑用户" : "新增用户" }}
          </DialogTitle>
          <DialogDescription class="text-sm text-neutral-600">
            {{
              editing
                ? `修改「${editing.name}」的资料，保存后立即生效。`
                : "创建后立即加入列表，并默认处于启用状态。"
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
        <form.Field name="name" :validators="nameValidators" v-slot="{ field }">
          <Field name="name" :invalid="errorOf(field) ? true : undefined">
            <FieldLabel>姓名</FieldLabel>
            <Input
              :value="field.state.value"
              autocomplete="name"
              placeholder="例如：周小满"
              class="h-9 rounded-md border-neutral-300 text-sm"
              @value-change="(value) => field.handleChange(value as string)"
              @blur="field.handleBlur()"
            />
            <FieldError v-if="errorOf(field)" match>{{ errorOf(field) }}</FieldError>
          </Field>
        </form.Field>

        <form.Field name="email" :validators="emailValidators" v-slot="{ field }">
          <Field name="email" :invalid="errorOf(field) ? true : undefined">
            <FieldLabel>邮箱</FieldLabel>
            <Input
              :value="field.state.value"
              type="email"
              autocomplete="email"
              placeholder="name@example.com"
              class="h-9 rounded-md border-neutral-300 text-sm"
              @value-change="(value) => field.handleChange(value as string)"
              @blur="field.handleBlur()"
            />
            <FieldError v-if="errorOf(field)" match>{{ errorOf(field) }}</FieldError>
          </Field>
        </form.Field>

        <form.Field name="role" v-slot="{ field }">
          <Field name="role">
            <FieldLabel>用户角色</FieldLabel>
            <Select
              :value="field.state.value"
              :items="roleOptions"
              @value-change="(value) => field.handleChange(value as Role)"
            >
              <SelectTrigger class="h-9 w-full justify-between rounded-md border-neutral-300 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent class="rounded-md border-neutral-200">
                <SelectItem v-for="item in roleOptions" :key="item.value" :value="item.value">
                  {{ item.label }}
                  <SelectItemIndicator />
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </form.Field>

        <!-- 新建时永远是启用状态，所以这个开关只在编辑时出现。 -->
        <form.Field v-if="editing" name="active" v-slot="{ field }">
          <Field name="active">
            <div class="flex items-center gap-2.5">
              <Checkbox
                :checked="field.state.value"
                @checked-change="(checked) => field.handleChange(checked === true)"
              >
                <CheckboxIndicator aria-hidden="true">
                  <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M2 6.5 4.6 9 10 3.5" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </CheckboxIndicator>
              </Checkbox>
              <FieldLabel class="text-sm font-normal">账号已启用</FieldLabel>
            </div>
          </Field>
        </form.Field>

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
              editing ? `将保存对「${editing.name}」资料和状态的修改` : '将新增一名用户并写入列表'
            "
            class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
          >
            {{ editing ? "保存修改" : "创建用户" }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
