<script setup lang="ts">
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/vue/alert-dialog"

/**
 * 删除确认：一个对话框服务所有行，调用方只需要把「要删谁」放进 title / detail。
 *
 * 用 AlertDialog 而不是 Dialog：它是警示语义（role=alertdialog），默认点击外部不关、
 * Esc 等于取消、焦点先落在「取消」上，正好符合"删除不该被手滑点掉"。
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    detail: string
    confirmLabel?: string
  }>(),
  { confirmLabel: "删除" },
)

const emit = defineEmits<{
  "update:open": [boolean]
  confirm: []
}>()

function onOpenChange(open: boolean, details?: { returnValue?: string }) {
  if (open) return
  emit("update:open", false)
  if (details?.returnValue === "confirm") emit("confirm")
}
</script>

<template>
  <AlertDialog :open="props.open" @open-change="onOpenChange">
    <AlertDialogBackdrop />
    <AlertDialogContent
      class="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
    >
      <AlertDialogTitle class="text-base font-semibold tracking-tight">
        {{ title }}
      </AlertDialogTitle>
      <AlertDialogDescription class="mt-2 text-sm leading-relaxed text-neutral-600">
        {{ detail }}
      </AlertDialogDescription>

      <div class="mt-6 flex justify-end gap-2">
        <AlertDialogClose
          class="inline-flex h-9 items-center justify-center rounded-md border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        >
          取消
        </AlertDialogClose>
        <AlertDialogClose
          value="confirm"
          data-variant="solid"
          @action="emit('confirm')"
          class="inline-flex h-9 items-center justify-center rounded-md border border-red-700 bg-red-700 px-3.5 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
        >
          {{ confirmLabel }}
        </AlertDialogClose>
      </div>
    </AlertDialogContent>
  </AlertDialog>
</template>
