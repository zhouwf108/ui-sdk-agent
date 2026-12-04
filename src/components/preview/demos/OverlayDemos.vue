<script setup lang="ts">
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/vue/alert-dialog"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@ui-sdk/vue/command"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/vue/dialog"
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/vue/drawer"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@ui-sdk/vue/hover-card"
import { Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@ui-sdk/vue/popover"
import { Toast, ToastDescription, ToastRegion, ToastTitle, toast } from "@ui-sdk/vue/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/vue/tooltip"
import { ref } from "vue"
import DemoCard from "../DemoCard.vue"

const ranCommand = ref("")

/** Toast 的四种类型：类型只改 data-type，图标/配色仍由皮肤决定。 */
const toastTypes = [
  { label: "成功", fire: () => toast.success("已保存", { description: "偏好设置已更新" }) },
  { label: "信息", fire: () => toast.info("有新版本", { description: "下次刷新后生效" }) },
  { label: "警告", fire: () => toast.warning("存储快满了", { description: "已使用 92%" }) },
  { label: "错误", fire: () => toast.error("保存失败", { description: "网络中断，请重试" }) },
]

function onCommand(details: unknown) {
  const value =
    details && typeof details === "object" && "value" in details
      ? (details as { value: unknown }).value
      : details
  ranCommand.value = String(value ?? "")
}
</script>

<template>
  <section id="overlay" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4 pt-8">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">浮层与反馈</h2>
      <p class="text-xs" style="color: var(--ui-muted-foreground)">
        浮层都渲染到 body 的顶层，读的是同一组变量；Esc 关闭并把焦点还回触发按钮。
      </p>
    </header>

    <DemoCard name="Dialog" note="打断式的任务容器，标题与描述负责命名和交代来龙去脉">
      <Dialog>
        <DialogTrigger>打开对话框</DialogTrigger>
        <DialogBackdrop />
        <DialogContent>
          <DialogTitle>项目详情</DialogTitle>
          <DialogDescription>确认无误后继续，改动会立即生效。</DialogDescription>
          <div class="mt-4 flex justify-end">
            <DialogClose>关闭</DialogClose>
          </div>
        </DialogContent>
      </Dialog>
      <span class="text-[11px]" style="color: var(--ui-muted-foreground)">底色、圆角、阴影都来自变量</span>
    </DemoCard>

    <DemoCard name="Alert Dialog" note="必须明确回答的问题，点背景不会关掉">
      <AlertDialog>
        <AlertDialogTrigger>删除项目</AlertDialogTrigger>
        <AlertDialogBackdrop />
        <AlertDialogContent>
          <AlertDialogTitle>确定删除这个项目？</AlertDialogTitle>
          <AlertDialogDescription>项目与其中的文件会对所有人消失，无法撤销。</AlertDialogDescription>
          <div class="mt-4 flex justify-end gap-2">
            <AlertDialogClose>取消</AlertDialogClose>
            <AlertDialogClose value="confirm">删除</AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </DemoCard>

    <DemoCard name="Drawer" note="从边缘拉出的面板，可以拖动或按 Esc 收起">
      <Drawer>
        <DrawerTrigger>打开筛选</DrawerTrigger>
        <DrawerBackdrop />
        <DrawerContent>
          <DrawerTitle>筛选</DrawerTitle>
          <DrawerDescription>缩小结果范围，随时可以重置。</DrawerDescription>
          <div class="mt-4 flex justify-end">
            <DrawerClose>完成</DrawerClose>
          </div>
        </DrawerContent>
      </Drawer>
    </DemoCard>

    <DemoCard name="Popover" note="点开的小面板，内容可以有交互">
      <Popover>
        <PopoverTrigger>分享</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>分享这份文档</PopoverTitle>
          <PopoverDescription>拿到链接的人都能查看。</PopoverDescription>
          <div class="mt-3 flex justify-end">
            <PopoverClose>完成</PopoverClose>
          </div>
        </PopoverContent>
      </Popover>
    </DemoCard>

    <DemoCard name="Tooltip" note="悬停或聚焦时出现的一句话提示，里面不能放可点的东西">
      <Tooltip>
        <TooltipTrigger>分享</TooltipTrigger>
        <TooltipContent>拿到链接的人都能查看</TooltipContent>
      </Tooltip>
    </DemoCard>

    <DemoCard name="Hover Card" note="悬停在链接上时给出预览，链接本身照常可以点">
      <HoverCard>
        <HoverCardTrigger href="#preview">@hollis</HoverCardTrigger>
        <HoverCardContent>
          <p class="text-xs font-medium" style="color: var(--ui-foreground)">Hollis Grant</p>
          <p class="mt-1 text-[11px]" style="color: var(--ui-muted-foreground)">支付团队的 design engineer。</p>
        </HoverCardContent>
      </HoverCard>
    </DemoCard>

    <DemoCard name="Toast" note="通知走队列，读屏会念标题与描述；类型只改 data-type">
      <button
        type="button"
        class="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium"
        style="border: 1px solid var(--ui-input); background: var(--ui-background); color: var(--ui-foreground)"
        @click="toast('已创建事件', { description: '周五 10:00，已加入日历' })"
      >
        默认
      </button>
      <button
        v-for="kind in toastTypes"
        :key="kind.label"
        type="button"
        class="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium"
        style="border: 1px solid var(--ui-input); background: var(--ui-background); color: var(--ui-foreground)"
        @click="kind.fire()"
      >
        {{ kind.label }}
      </button>
      <ToastRegion>
        <Toast>
          <ToastTitle />
          <ToastDescription />
        </Toast>
      </ToastRegion>
    </DemoCard>

    <DemoCard name="Command" note="命令面板：输入即过滤，回车执行" stack>
      <div class="w-80">
        <Command @action="onCommand">
          <CommandInput aria-label="搜索命令" placeholder="输入命令…" />
          <CommandEmpty>没有匹配的命令</CommandEmpty>
          <CommandList>
            <CommandItem value="new-file">新建文件</CommandItem>
            <CommandItem value="new-folder">新建文件夹</CommandItem>
            <CommandItem value="rename">重命名</CommandItem>
          </CommandList>
        </Command>
      </div>
      <output class="text-[11px]" style="color: var(--ui-muted-foreground)">
        {{ ranCommand ? `执行了：${ranCommand}` : "还没有执行命令" }}
      </output>
    </DemoCard>
  </section>
</template>
