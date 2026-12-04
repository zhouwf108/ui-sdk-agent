<script setup lang="ts">
import {
  Autocomplete,
  AutocompleteArrow,
  AutocompleteClear,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteItemIcon,
  AutocompleteItems,
  AutocompleteItemText,
  AutocompleteLabel,
  AutocompleteList,
  AutocompleteSeparator,
  AutocompleteStatus,
  AutocompleteTrigger,
} from "@ui-sdk/vue/autocomplete"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogShortcut,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/vue/alert-dialog"
import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "@ui-sdk/vue/calendar"
import {
  Carousel,
  CarouselContent,
  CarouselIndicator,
  CarouselIndicatorGroup,
  CarouselItem,
  CarouselPlayToggle,
  CarouselViewport,
} from "@ui-sdk/vue/carousel"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaCanvas,
  ColorPickerAreaThumb,
  ColorPickerChannelInput,
  ColorPickerEyeDropper,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/vue/color-picker"
import {
  Combobox,
  ComboboxArrow,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxChipsOverflow,
  ComboboxClear,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIcon,
  ComboboxItemIndicator,
  ComboboxItems,
  ComboboxItemText,
  ComboboxLabel,
  ComboboxList,
  ComboboxSelectAll,
  ComboboxSeparator,
  ComboboxStatus,
  ComboboxTrigger,
  ComboboxValue,
  ComboboxValueIcon,
} from "@ui-sdk/vue/combobox"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItems,
  CommandItemText,
  CommandList,
  CommandPage,
  CommandSeparator,
  CommandShortcut,
  CommandStatus,
  createCommandController,
  type CommandData,
} from "@ui-sdk/vue/command"
import { DateInput, DateInputSegment } from "@ui-sdk/vue/date-input"
import {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger,
} from "@ui-sdk/vue/date-picker"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/vue/dialog"
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerShortcut,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/vue/drawer"
import { Field, FieldControl, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@ui-sdk/vue/field"
import { HoverCard, HoverCardArrow, HoverCardContent, HoverCardTrigger } from "@ui-sdk/vue/hover-card"
import {
  ImageCropper,
  ImageCropperFlip,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperRotate,
  ImageCropperSelection,
  ImageCropperViewport,
  ImageCropperZoom,
} from "@ui-sdk/vue/image-cropper"
import { Input } from "@ui-sdk/vue/input"
import {
  Listbox,
  ListboxGroup,
  ListboxGroupLabel,
  ListboxItem,
  ListboxItemIcon,
  ListboxItemIndicator,
  ListboxItems,
  ListboxSeparator,
} from "@ui-sdk/vue/listbox"
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuContextTrigger,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuItemIndicator,
  MenuItems,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  type MenuData,
} from "@ui-sdk/vue/menu"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuLinkIcon,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "@ui-sdk/vue/navigation-menu"
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
  NumberInputScrubArea,
  NumberInputScrubAreaCursor,
} from "@ui-sdk/vue/number-input"
import { OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from "@ui-sdk/vue/otp-input"
import {
  Pagination,
  PaginationEllipsis,
  PaginationFirst,
  PaginationItem,
  PaginationLast,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from "@ui-sdk/vue/pagination"
import { Popover, PopoverArrow, PopoverContent, PopoverDescription, PopoverShortcut, PopoverTitle, PopoverTrigger } from "@ui-sdk/vue/popover"
import { Rating, RatingItem } from "@ui-sdk/vue/rating"
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaCorner,
  ScrollAreaScrollbar,
  ScrollAreaScrollToEnd,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/vue/scroll-area"
import {
  Select,
  SelectArrow,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectGroupLabel,
  SelectInput,
  SelectItem,
  SelectItemIcon,
  SelectItemIndicator,
  SelectItems,
  SelectItemText,
  SelectLabel,
  SelectSelectAll,
  SelectSeparator,
  SelectStatus,
  SelectTrigger,
  SelectValue,
  SelectValueIcon,
  type ListData,
} from "@ui-sdk/vue/select"
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab, TabsTabIcon } from "@ui-sdk/vue/tabs"
import { TimeInput, TimeInputSegment } from "@ui-sdk/vue/time-input"
import { Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, createToaster } from "@ui-sdk/vue/toast"
import { Toggle, ToggleIcon } from "@ui-sdk/vue/toggle"
import { TokenInput, TokenInputEditor, TokenInputToken, TokenInputTokenRemove, type TokenInputValue } from "@ui-sdk/vue/token-input"
import { Toolbar, ToolbarButton, ToolbarInput, ToolbarLink, ToolbarSeparator } from "@ui-sdk/vue/toolbar"
import { Tooltip, TooltipArrow, TooltipContent, TooltipShortcut, TooltipTrigger } from "@ui-sdk/vue/tooltip"
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemCheckbox,
  TreeItemIndicator,
  TreeItemLabel,
  TreeItems,
} from "@ui-sdk/vue/tree"
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuGroup,
  TriggerMenuGroupLabel,
  TriggerMenuHint,
  TriggerMenuInput,
  TriggerMenuItem,
  TriggerMenuItemIcon,
  TriggerMenuItems,
  TriggerMenuList,
  TriggerMenuSeparator,
  TriggerMenuStatus,
  type TriggerMenuData,
} from "@ui-sdk/vue/trigger-menu"
import {
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
  WaterfallTick,
  type WaterfallData,
} from "@ui-sdk/vue/waterfall"
import hero from "@/assets/hero.png"
import { h, ref } from "vue"
import DemoCard from "../DemoCard.vue"

/** 不装图标库，用几个 12px 的线性图标代替，语义与装饰都够用。 */
const icon = (d: string) => ({
  render: () =>
    h(
      "svg",
      {
        viewBox: "0 0 24 24",
        width: 12,
        height: 12,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      },
      [h("path", { d })],
    ),
})
const CheckIcon = icon("m5 12 5 5L20 7")
const ChevronRightIcon = icon("m9 18 6-6-6-6")
const ChevronLeftIcon = icon("m15 18-6-6 6-6")
const ChevronDownIcon = icon("m6 9 6 6 6-6")
const ChevronsLeftIcon = icon("m11 17-5-5 5-5M18 17l-5-5 5-5")
const ChevronsRightIcon = icon("m6 17 5-5-5-5M13 17l5-5-5-5")
const XIcon = icon("M18 6 6 18M6 6l12 12")
const PlusIcon = icon("M12 5v14M5 12h14")
const StarIcon = icon("m12 3 2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 18.2 5.9 21.6l1.4-6.8L2.2 10l6.9-.8z")
const FileIcon = icon("M14 3H7v18h10V6z M14 3v4h4")
const UserIcon = icon("M16 21v-2a4 4 0 0 0-8 0v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8")
const FolderIcon = icon("M3 7h6l2 2h10v10H3z")
const PipetteIcon = icon("m2 22 6-6 M14 4l6 6 M9 9l6 6")

/** CalendarDay 的默认文案是 Intl 的「16日」，这里只留日号。 */
const dayNumber = (iso: string) => Number(iso.slice(8))

const memberGroups = [
  {
    label: "产品",
    items: [
      { value: "hollis", label: "Hollis Grant", icon: UserIcon },
      { value: "ines", label: "Inès Moreau", icon: UserIcon },
    ],
  },
  {
    label: "工程",
    items: [
      { value: "kofi", label: "Kofi Mensah", icon: UserIcon },
      { value: "wren", label: "Wren Takahashi", icon: UserIcon },
    ],
  },
]

const memberData: ListData = [
  { value: "hollis", label: "Hollis Grant", keywords: ["design"] },
  { type: "separator" },
  { type: "group", label: "工程", items: [{ value: "kofi", label: "Kofi Mensah" }, { value: "wren", label: "Wren Takahashi" }] },
]

const fileMenu: MenuData = [
  { value: "new", label: "新建文件", shortcut: "mod+n" },
  { value: "open", label: "打开…", shortcut: "mod+o" },
  { type: "separator" },
  { type: "group", label: "最近", items: [{ value: "agents", label: "AGENTS.md" }, { value: "readme", label: "README.md" }] },
]

const commandData: CommandData = [
  {
    type: "group",
    label: "工作区",
    items: [
      { value: "theme", label: "切换主题", shortcut: "mod+t" },
      { value: "team", label: "切换团队" },
    ],
  },
  { type: "separator" },
  { value: "settings", label: "打开设置", shortcut: "mod+," },
]

const triggerCommands: TriggerMenuData = [
  {
    value: "status",
    label: "status",
    arguments: [
      { name: "status", hint: "<status>", required: true, items: ["available", "busy", "away"] },
      { name: "until", hint: "[until]", items: ["30m", "1h", "today"] },
    ],
  },
  { value: "search", label: "search", arguments: [{ name: "query", hint: "<query>", required: true }] },
  { value: "clear", label: "clear" },
]

const treeData = [
  {
    value: "src",
    label: "src",
    children: [
      { value: "src/index.ts", label: "index.ts" },
      { value: "src/router.ts", label: "router.ts" },
    ],
  },
  { value: "package.json", label: "package.json" },
]

const spans: WaterfallData = [
  {
    value: "document",
    label: "/",
    start: 0,
    duration: 182,
    children: [
      { value: "app-css", label: "app.css", start: 205, duration: 120 },
      { value: "app-js", label: "app.js", start: 192, duration: 410 },
    ],
  },
  { value: "api-user", label: "GET /api/me", start: 610, duration: 240 },
]

const tags = ref(["Bug", "Feature", "Design"])
const pageStack = ref<string[]>([])
const commandApi = createCommandController()
const localToast = createToaster()
const presets = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#0ea5e9", "#6366f1", "#a855f7", "#ec4899"]
const draftTokens: TokenInputValue = [
  "解释一下 ",
  { type: "file", value: "src/router.ts", label: "router.ts" },
]

function createTag(query: string) {
  tags.value = [...tags.value, query]
}

function onCommandAction(value: string) {
  if (value === "back") commandApi.pop()
}

function onContextAction(value: unknown) {
  localToast(`选择了 ${String(value)}`)
}
</script>

<template>
  <section id="parts" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4 pt-8">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">子部件全集</h2>
      <p class="text-xs leading-relaxed" style="color: var(--ui-muted-foreground)">
        根组件之外，每个模块还导出一批可视子部件：分组标题、图标位、快捷键、箭头、状态行、数据项渲染器。这里逐个放出来，
        只为证明它们可用、长得对，并且同样进 agent 快照。
      </p>
    </header>

    <DemoCard name="Menu · 子菜单 / 快捷键 / 图标" note="MenuSub 可三级嵌套；shortcut prop 自动渲染 MenuShortcut，也可以手写一个；MenuItemIcon 不进可访问名" stack>
      <Menu @action="onContextAction">
        <MenuTrigger>编辑</MenuTrigger>
        <MenuContent>
          <MenuItem value="undo" shortcut="mod+z">撤销</MenuItem>
          <MenuItem value="redo" shortcut="mod+shift+z">重做</MenuItem>
          <MenuSeparator />
          <MenuSub>
            <MenuSubTrigger>
              查找
              <ChevronRightIcon />
            </MenuSubTrigger>
            <MenuSubContent>
              <MenuItem value="find" shortcut="mod+f">查找…</MenuItem>
              <MenuSub>
                <MenuSubTrigger>
                  查找范围
                  <ChevronRightIcon />
                </MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem value="file">当前文件</MenuItem>
                  <MenuItem value="workspace">整个工作区</MenuItem>
                </MenuSubContent>
              </MenuSub>
            </MenuSubContent>
          </MenuSub>
          <MenuGroup>
            <MenuGroupLabel>分享</MenuGroupLabel>
            <MenuItem value="link">
              <MenuItemIcon><FileIcon /></MenuItemIcon>
              复制链接
              <MenuShortcut>⌘K</MenuShortcut>
            </MenuItem>
            <MenuItem value="mail">
              <MenuItemIcon><UserIcon /></MenuItemIcon>
              通过邮件发送
            </MenuItem>
          </MenuGroup>
        </MenuContent>
      </Menu>
    </DemoCard>

    <DemoCard name="Menu · 勾选 / 单选" note="MenuCheckboxItem 默认不关菜单；MenuItemIndicator 加 keep-mounted 占住勾位；MenuRadioGroup 用 name 在回调里认组" stack>
      <Menu>
        <MenuTrigger>视图</MenuTrigger>
        <MenuContent>
          <MenuGroup>
            <MenuGroupLabel>外观</MenuGroupLabel>
            <MenuCheckboxItem value="status-bar" default-checked>
              <MenuItemIndicator keep-mounted><CheckIcon /></MenuItemIndicator>
              状态栏
            </MenuCheckboxItem>
            <MenuCheckboxItem value="minimap">
              <MenuItemIndicator keep-mounted><CheckIcon /></MenuItemIndicator>
              缩略图
            </MenuCheckboxItem>
          </MenuGroup>
          <MenuSeparator />
          <MenuRadioGroup name="density" default-value="comfortable">
            <MenuGroupLabel>密度</MenuGroupLabel>
            <MenuRadioItem value="compact">
              <MenuItemIndicator />
              紧凑
            </MenuRadioItem>
            <MenuRadioItem value="comfortable">
              <MenuItemIndicator />
              舒适
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
    </DemoCard>

    <DemoCard name="Menu · 上下文菜单 / 数据菜单" note="MenuContextTrigger 支持右键、长按和 Shift+F10；右边把整份 MenuData 交给 MenuItems 渲染" stack>
      <Menu @action="onContextAction">
        <MenuContextTrigger tabindex="0" class="rounded-md border px-3 py-1.5 text-xs" style="border-color: var(--ui-input)">
          在这里右键
        </MenuContextTrigger>
        <MenuContent>
          <MenuItem value="back">后退</MenuItem>
          <MenuItem value="forward" disabled>前进</MenuItem>
          <MenuSeparator />
          <MenuItem value="reload">重新加载</MenuItem>
        </MenuContent>
      </Menu>
      <Menu :items="fileMenu" @action="onContextAction">
        <MenuTrigger>数据菜单</MenuTrigger>
        <MenuContent>
          <MenuItems :items="fileMenu" />
        </MenuContent>
      </Menu>
    </DemoCard>

    <DemoCard name="Toolbar · 输入 / 链接" note="ToolbarInput 保留 Home/End 和方向键给光标，走到头再按才换项；ToolbarLink 保持链接行为" stack>
      <Toolbar aria-label="编辑器工具栏">
        <ToolbarButton>撤销</ToolbarButton>
        <ToolbarSeparator />
        <ToolbarInput aria-label="查找" placeholder="查找…" />
        <ToolbarSeparator />
        <ToolbarLink href="#parts">文件改动</ToolbarLink>
        <ToolbarLink href="#parts">检查项</ToolbarLink>
      </Toolbar>
    </DemoCard>

    <DemoCard name="Toggle · 图标 / Pagination · 首末页" note="ToggleIcon 带 mirror，在 RTL 里自动翻转；图标按钮里不要再写文字——皮肤按只读图标给 2rem 宽，文字会被压掉。PaginationFirst/Last 默认皮肤没有任何规则（0×0），这里的尺寸和双箭头是本页自己补的" stack>
      <Toggle aria-label="收藏" default-pressed>
        <ToggleIcon :mirror="false"><StarIcon /></ToggleIcon>
      </Toggle>
      <Pagination aria-label="分页（带首末页）" :page-count="12" class="mt-1">
        <PaginationList v-slot="{ state }">
          <PaginationItem>
            <PaginationFirst
              aria-label="第一页"
              class="inline-flex size-8 items-center justify-center"
              style="border: 1px solid transparent; border-radius: var(--ui-radius); color: var(--ui-foreground)"
            >
              <ChevronsLeftIcon />
            </PaginationFirst>
          </PaginationItem>
          <PaginationItem><PaginationPrevious aria-label="上一页" /></PaginationItem>
          <PaginationItem v-for="item in state.items" :key="item">
            <PaginationLink v-if="typeof item === 'number'" :page="item" />
            <PaginationEllipsis v-else />
          </PaginationItem>
          <PaginationItem><PaginationNext aria-label="下一页" /></PaginationItem>
          <PaginationItem>
            <PaginationLast
              aria-label="最后一页"
              class="inline-flex size-8 items-center justify-center"
              style="border: 1px solid transparent; border-radius: var(--ui-radius); color: var(--ui-foreground)"
            >
              <ChevronsRightIcon />
            </PaginationLast>
          </PaginationItem>
        </PaginationList>
      </Pagination>
    </DemoCard>

    <DemoCard name="Field · 字段集 / 自定义控件" note="FieldSet 是原生 fieldset，禁用会连坐；FieldControl 给没有自家组件的原生控件接上标签与错误" stack>
      <FieldSet class="w-full max-w-md">
        <FieldLegend>收货地址</FieldLegend>
        <FieldDescription>只在配送时使用，不会对外展示。</FieldDescription>
        <FieldGroup class="mt-3 flex flex-col gap-3">
          <Field name="street">
            <FieldLabel>街道</FieldLabel>
            <Input placeholder="例如：文三路 478 号" autocomplete="street-address" />
          </Field>
          <div class="grid grid-cols-2 gap-3">
            <Field name="city">
              <FieldLabel>城市</FieldLabel>
              <Input placeholder="杭州" autocomplete="address-level2" />
            </Field>
            <Field name="postal-code">
              <FieldLabel>邮编</FieldLabel>
              <Input placeholder="310012" autocomplete="postal-code" />
            </Field>
          </div>
          <Field name="department">
            <FieldLabel>部门</FieldLabel>
            <FieldControl name="department">
              <template #render="{ props }">
                <select
                  v-bind="props"
                  class="h-9 w-full rounded-md px-2 text-xs"
                  style="border: 1px solid var(--ui-input); background: var(--ui-background); color: var(--ui-foreground)"
                >
                  <option value="design">设计</option>
                  <option value="engineering">工程</option>
                </select>
              </template>
            </FieldControl>
          </Field>
        </FieldGroup>
      </FieldSet>
    </DemoCard>

    <DemoCard
      name="Select · 分组 / 图标 / 全选 / 清空 / 搜索 / 箭头"
      note="SelectLabel 命名触发器；SelectValueIcon 跟选项图标联动；SelectInput + SelectEmpty + SelectStatus 组成搜索；SelectItems 可直接吃 ListData"
      stack
    >
      <div class="flex flex-wrap items-start gap-4">
        <Select multiple :default-value="['hollis', 'kofi']" placeholder="未指派" class="w-64">
          <SelectLabel class="mb-1 block text-[11px]">项目成员</SelectLabel>
          <div class="flex items-center gap-1">
            <SelectTrigger class="min-w-0 flex-1" aria-label="项目成员">
              <SelectValueIcon />
              <SelectValue :max-labels="2" :get-more-label="(count: number) => `另外 ${count} 人`" />
            </SelectTrigger>
            <SelectClear aria-label="清空成员"><XIcon /></SelectClear>
          </div>
          <SelectContent class="overflow-visible">
            <SelectArrow />
            <SelectInput aria-label="搜索成员" placeholder="搜索成员…" />
            <SelectStatus v-slot="{ state }" class="px-2 py-1 text-[10px]" style="color: var(--ui-muted-foreground)">
              {{ state.loading ? "加载中…" : `${state.count ?? 0} 个结果` }}
            </SelectStatus>
            <SelectEmpty>没有匹配的成员</SelectEmpty>
            <SelectSelectAll v-slot="{ state }" class="px-2 py-1.5 text-xs">
              全选
              <CheckIcon v-if="state.checked" />
            </SelectSelectAll>
            <SelectSeparator />
            <SelectGroup v-for="group in memberGroups" :key="group.label">
              <SelectGroupLabel>{{ group.label }}</SelectGroupLabel>
              <SelectItem v-for="member in group.items" :key="member.value" :value="member.value" :label="member.label">
                <SelectItemIcon><component :is="member.icon" /></SelectItemIcon>
                <SelectItemText>{{ member.label }}</SelectItemText>
                <SelectItemIndicator><CheckIcon /></SelectItemIndicator>
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <div class="w-56">
          <Select :items="memberData" placeholder="数据项">
            <SelectTrigger class="w-full" aria-label="数据项选择"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItems :items="memberData" /></SelectContent>
          </Select>
          <p class="mt-1 text-[10px]" style="color: var(--ui-muted-foreground)">SelectItems 直接渲染 ListData</p>
        </div>
      </div>
    </DemoCard>

    <DemoCard
      name="Combobox · 分组 / 全选 / 创建 / 溢出 / 图标 / 状态 / 箭头"
      note="ChipsOverflow 把放不下的 chip 折成 +N；ComboboxCreate 在无精确匹配时出现；单值框用 ValueIcon / Clear / Trigger"
      stack
    >
      <div class="flex flex-wrap items-start gap-4">
        <Combobox multiple :default-value="['hollis', 'kofi', 'wren']" :item-to-label="(value: string) => value" class="w-72">
          <ComboboxLabel class="text-[11px]">负责人</ComboboxLabel>
          <ComboboxChips
            class="flex min-h-8 flex-wrap items-center gap-1 rounded-md border p-1"
            style="border-color: var(--ui-input); background: var(--ui-background)"
          >
            <ComboboxValue v-slot="{ state }">
              <ComboboxChip
                v-for="(value, index) in state.value as string[]"
                :key="value"
                :value="value"
                class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px]"
                style="background: var(--ui-muted); color: var(--ui-foreground)"
              >
                {{ state.labels[index] }}
                <ComboboxChipRemove :aria-label="`移除 ${state.labels[index]}`" class="inline-flex">
                  <XIcon />
                </ComboboxChipRemove>
              </ComboboxChip>
            </ComboboxValue>
            <ComboboxChipsOverflow>
              <template #render="{ props, state }">
                <span
                  v-bind="props"
                  :title="state.labels.join('、')"
                  class="rounded px-1.5 py-0.5 text-[11px]"
                  style="background: var(--ui-muted); color: var(--ui-muted-foreground)"
                >
                  +{{ state.count }}
                </span>
              </template>
            </ComboboxChipsOverflow>
            <ComboboxInput class="min-w-16 flex-1 text-xs" placeholder="添加…" aria-label="负责人" />
          </ComboboxChips>
          <ComboboxContent class="overflow-visible">
            <ComboboxArrow />
            <ComboboxStatus v-slot="{ state }" class="px-2 py-1 text-[10px]" style="color: var(--ui-muted-foreground)">
              {{ state.loading ? "搜索中…" : `${state.count ?? 0} 项` }}
            </ComboboxStatus>
            <ComboboxEmpty>没有匹配项</ComboboxEmpty>
            <ComboboxList>
              <ComboboxSelectAll class="px-2 py-1.5 text-xs">全选</ComboboxSelectAll>
              <ComboboxSeparator />
              <ComboboxGroup v-for="group in memberGroups" :key="group.label">
                <ComboboxGroupLabel>{{ group.label }}</ComboboxGroupLabel>
                <ComboboxItem v-for="member in group.items" :key="member.value" :value="member.value" :label="member.label">
                  <ComboboxItemIcon><component :is="member.icon" /></ComboboxItemIcon>
                  <ComboboxItemText>{{ member.label }}</ComboboxItemText>
                  <ComboboxItemIndicator><CheckIcon /></ComboboxItemIndicator>
                </ComboboxItem>
              </ComboboxGroup>
              <ComboboxGroup v-if="tags.length">
                <ComboboxGroupLabel>自定义</ComboboxGroupLabel>
                <ComboboxItem v-for="tag in tags" :key="tag" :value="tag" :label="tag">
                  <ComboboxItemText>{{ tag }}</ComboboxItemText>
                  <ComboboxItemIndicator><CheckIcon /></ComboboxItemIndicator>
                </ComboboxItem>
              </ComboboxGroup>
              <ComboboxCreate v-slot="{ state }" :min-length="2" :on-create="createTag">
                <PlusIcon />
                创建「{{ state.query }}」
              </ComboboxCreate>
            </ComboboxList>
          </ComboboxContent>
        </Combobox>

        <div class="w-60">
          <Combobox default-value="kofi">
            <div class="flex items-center gap-1">
              <ComboboxValueIcon />
              <ComboboxInput class="min-w-0 flex-1 text-xs" aria-label="直接负责人" />
              <ComboboxClear aria-label="清空负责人"><XIcon /></ComboboxClear>
              <ComboboxTrigger aria-label="展开负责人" />
            </div>
            <ComboboxContent>
              <ComboboxList>
                <ComboboxItem v-for="member in memberGroups.flatMap((group) => group.items)" :key="member.value" :value="member.value" :label="member.label">
                  <ComboboxItemIcon><component :is="member.icon" /></ComboboxItemIcon>
                  {{ member.label }}
                  <ComboboxItemIndicator><CheckIcon /></ComboboxItemIndicator>
                </ComboboxItem>
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <p class="mt-1 text-[10px]" style="color: var(--ui-muted-foreground)">ComboboxValueIcon / Clear / Trigger / ItemIcon</p>

          <Combobox :items="memberData" class="mt-3">
            <ComboboxInput class="w-full" aria-label="数据组合框" placeholder="数据组合框…" />
            <ComboboxContent><ComboboxList><ComboboxItems :items="memberData" /></ComboboxList></ComboboxContent>
          </Combobox>
          <p class="mt-1 text-[10px]" style="color: var(--ui-muted-foreground)">ComboboxItems 直接渲染 ListData</p>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="Command · 分组 / 快捷键 / 图标 / 分页 / 状态 / 数据" note="CommandPage + 条目的 page 组成二级命令；CommandShortcut 跟条目 shortcut 走；右栏是 CommandItems 的数据渲染" stack>
      <div class="flex flex-wrap items-start gap-4">
        <div class="w-72">
          <Command v-model:pages="pageStack" @action="onCommandAction">
            <CommandInput aria-label="命令" placeholder="搜索命令…" />
            <CommandStatus v-slot="{ state }" class="px-2 text-[10px]" style="color: var(--ui-muted-foreground)">
              {{ state.loading ? "搜索中…" : `${state.count ?? 0} 条` }}
            </CommandStatus>
            <CommandEmpty>没有匹配的命令</CommandEmpty>
            <CommandList>
              <CommandPage>
                <CommandGroup>
                  <CommandGroupLabel>工作区</CommandGroupLabel>
                  <CommandItem value="theme" page="theme" shortcut="mod+t">
                    <CommandItemIcon><FolderIcon /></CommandItemIcon>
                    <CommandItemText>切换主题</CommandItemText>
                    <CommandShortcut />
                  </CommandItem>
                  <CommandItem value="team" page="team">
                    <CommandItemIcon><UserIcon /></CommandItemIcon>
                    <CommandItemText>切换团队</CommandItemText>
                  </CommandItem>
                </CommandGroup>
                <CommandSeparator />
                <CommandItem value="settings" shortcut="mod+,">
                  <CommandItemIcon><FileIcon /></CommandItemIcon>
                  <CommandItemText>打开设置</CommandItemText>
                  <CommandShortcut />
                </CommandItem>
              </CommandPage>
              <CommandPage value="theme">
                <CommandItem v-for="theme in ['浅色', '深色', '跟随系统']" :key="theme" :value="theme">{{ theme }}</CommandItem>
              </CommandPage>
              <CommandPage value="team">
                <CommandItem v-for="team in ['设计', '工程']" :key="team" :value="team">{{ team }}</CommandItem>
              </CommandPage>
              <CommandItem v-if="pageStack.length" value="back">← 返回</CommandItem>
            </CommandList>
          </Command>
        </div>
        <div class="w-72">
          <Command :items="commandData" @action="onCommandAction">
            <CommandInput aria-label="数据命令" placeholder="数据命令…" />
            <CommandList><CommandItems :items="commandData" /></CommandList>
          </Command>
          <p class="mt-1 text-[10px]" style="color: var(--ui-muted-foreground)">CommandItems 直接渲染 CommandData</p>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="Autocomplete · 分组 / 图标 / 清空 / 触发 / 状态 / 箭头 / 数据" note="Autocomplete 只做建议，不清空也允许自由输入；Arrow 跟随弹层实际方向" stack>
      <div class="flex flex-wrap items-start gap-4">
        <div class="w-64">
          <Autocomplete>
            <AutocompleteLabel class="text-[11px]">收件人</AutocompleteLabel>
            <div class="flex items-center gap-1">
              <AutocompleteInput class="min-w-0 flex-1 text-xs" placeholder="输入名字…" />
              <AutocompleteClear aria-label="清空收件人"><XIcon /></AutocompleteClear>
              <AutocompleteTrigger aria-label="展开建议"><ChevronDownIcon /></AutocompleteTrigger>
            </div>
            <AutocompleteContent class="overflow-visible">
              <AutocompleteArrow />
              <AutocompleteStatus v-slot="{ state }" class="px-2 py-1 text-[10px]" style="color: var(--ui-muted-foreground)">
                {{ state.count ?? 0 }} 条建议
              </AutocompleteStatus>
              <AutocompleteEmpty>没有建议</AutocompleteEmpty>
              <AutocompleteList>
                <template v-for="(group, index) in memberGroups" :key="group.label">
                  <AutocompleteSeparator v-if="index > 0" />
                  <AutocompleteGroup>
                    <AutocompleteGroupLabel>{{ group.label }}</AutocompleteGroupLabel>
                    <AutocompleteItem v-for="member in group.items" :key="member.value" :value="member.value" :label="member.label">
                      <AutocompleteItemIcon><component :is="member.icon" /></AutocompleteItemIcon>
                      <AutocompleteItemText>{{ member.label }}</AutocompleteItemText>
                    </AutocompleteItem>
                  </AutocompleteGroup>
                </template>
              </AutocompleteList>
            </AutocompleteContent>
          </Autocomplete>
        </div>
        <div class="w-56">
          <Autocomplete :items="['Apple', 'Apricot', 'Banana']">
            <AutocompleteInput class="w-full" aria-label="水果数据" placeholder="水果数据…" />
            <AutocompleteContent>
              <AutocompleteList>
                <AutocompleteItems :items="['Apple', 'Apricot', 'Banana']" />
              </AutocompleteList>
            </AutocompleteContent>
          </Autocomplete>
          <p class="mt-1 text-[10px]" style="color: var(--ui-muted-foreground)">AutocompleteItems 直接渲染数据</p>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="TriggerMenu · 分组 / 图标 / 空状态 / 参数提示 / 数据" note="中间那个输入 @ 看分组与图标；左边输入 /status 后 TriggerMenuHint 会在光标处提示还没填的参数" stack>
      <div class="flex flex-wrap items-start gap-4">
        <div class="w-64">
          <TriggerMenu :triggers="[{ char: '/', boundary: 'start', type: 'command', items: triggerCommands }]">
            <TriggerMenuInput aria-label="命令输入" placeholder="输入 / 命令…" />
            <TriggerMenuHint />
            <TriggerMenuContent>
              <TriggerMenuStatus v-slot="{ state }" class="px-2 py-1 text-[10px]" style="color: var(--ui-muted-foreground)">
                {{ state.loading ? "加载中…" : `${state.count ?? 0} 项` }}
              </TriggerMenuStatus>
              <TriggerMenuEmpty>没有匹配的命令</TriggerMenuEmpty>
              <TriggerMenuList />
            </TriggerMenuContent>
          </TriggerMenu>
        </div>
        <div class="w-56">
          <TriggerMenu :triggers="[{ char: '@' }]">
            <TriggerMenuInput aria-label="提及" placeholder="输入 @ 提及…" />
            <TriggerMenuContent>
              <TriggerMenuList>
                <TriggerMenuGroup>
                  <TriggerMenuGroupLabel>产品</TriggerMenuGroupLabel>
                  <TriggerMenuItem value="hollis" label="Hollis">
                    <TriggerMenuItemIcon><UserIcon /></TriggerMenuItemIcon>
                    Hollis
                  </TriggerMenuItem>
                  <TriggerMenuItem value="ines" label="Inès">
                    <TriggerMenuItemIcon><UserIcon /></TriggerMenuItemIcon>
                    Inès
                  </TriggerMenuItem>
                </TriggerMenuGroup>
                <TriggerMenuSeparator />
                <TriggerMenuGroup>
                  <TriggerMenuGroupLabel>工程</TriggerMenuGroupLabel>
                  <TriggerMenuItem value="kofi" label="Kofi">
                    <TriggerMenuItemIcon><UserIcon /></TriggerMenuItemIcon>
                    Kofi
                  </TriggerMenuItem>
                </TriggerMenuGroup>
              </TriggerMenuList>
            </TriggerMenuContent>
          </TriggerMenu>
        </div>
        <div class="w-56">
          <TriggerMenu :triggers="[{ char: '#', items: ['Vue', 'Vite', 'Tailwind'] }]">
            <TriggerMenuInput aria-label="标签提及" placeholder="输入 # 标签…" />
            <TriggerMenuContent>
              <TriggerMenuList>
                <TriggerMenuItems :items="['Vue', 'Vite', 'Tailwind']" />
              </TriggerMenuList>
            </TriggerMenuContent>
          </TriggerMenu>
          <p class="mt-1 text-[10px]" style="color: var(--ui-muted-foreground)">TriggerMenuItems 直接渲染数据</p>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="Listbox · 分组 / 图标 / 分隔 / 数据" note="分组标题会被读屏念出；ListboxItems 则按 ListData 生成同样的结构" stack>
      <div class="flex flex-wrap items-start gap-4">
        <Listbox multiple :default-value="['kofi']" aria-label="成员" class="w-52">
          <template v-for="(group, index) in memberGroups" :key="group.label">
            <ListboxSeparator v-if="index > 0" />
            <ListboxGroup>
              <ListboxGroupLabel>{{ group.label }}</ListboxGroupLabel>
              <ListboxItem v-for="member in group.items" :key="member.value" :value="member.value" :label="member.label">
                <ListboxItemIcon><component :is="member.icon" /></ListboxItemIcon>
                {{ member.label }}
                <ListboxItemIndicator><CheckIcon /></ListboxItemIndicator>
              </ListboxItem>
            </ListboxGroup>
          </template>
        </Listbox>
        <Listbox :items="memberData" aria-label="数据列表" class="w-52">
          <ListboxItems :items="memberData" />
        </Listbox>
      </div>
    </DemoCard>

    <DemoCard name="Number · 擦洗 / OTP · 分隔 / Rating · 自定义星" note="拖动 X 字母改数值（Shift 大步、Alt 小步）；OTPInputSeparator 不进输入序列；RatingItem 可在默认槽里换图标" stack>
      <div class="flex flex-wrap items-center gap-6">
        <NumberInput :default-value="120" :min="0">
          <NumberInputGroup class="w-32">
            <NumberInputScrubArea :pixels-per-step="1">
              <span aria-hidden="true" class="px-1 text-[11px]">X</span>
              <NumberInputScrubAreaCursor><ChevronRightIcon /></NumberInputScrubAreaCursor>
            </NumberInputScrubArea>
            <NumberInputControl aria-label="X 位置" />
          </NumberInputGroup>
        </NumberInput>

        <OTPInput :max-length="6" aria-label="验证码">
          <OTPInputGroup>
            <OTPInputSlot :index="0" />
            <OTPInputSlot :index="1" />
            <OTPInputSlot :index="2" />
            <OTPInputSeparator />
            <OTPInputSlot :index="3" />
            <OTPInputSlot :index="4" />
            <OTPInputSlot :index="5" />
          </OTPInputGroup>
        </OTPInput>

        <Rating aria-label="评分（半星）" :max="5" :step="0.5" :default-value="3.5">
          <RatingItem><StarIcon /></RatingItem>
        </Rating>
      </div>
    </DemoCard>

    <DemoCard name="Date · 自定义分段 / Time · 自定义分段 / DatePicker · 清空" note="分段槽拿到 state.segments，可按 key 自绘分隔符；DatePickerClear 在没有值时自己隐藏" stack>
      <div class="flex flex-wrap items-start gap-5">
        <Field class="w-44">
          <FieldLabel>日期</FieldLabel>
          <DateInput v-slot="{ state }" default-value="2026-11-02">
            <template v-for="segment in state.segments" :key="segment.key">
              <DateInputSegment v-if="segment.editable" :segment="segment" />
              <DateInputSegment v-else :segment="segment">–</DateInputSegment>
            </template>
          </DateInput>
        </Field>

        <Field class="w-36">
          <FieldLabel>时间</FieldLabel>
          <TimeInput v-slot="{ state }" default-value="09:30">
            <template v-for="segment in state.segments" :key="segment.key">
              <TimeInputSegment v-if="segment.editable" :segment="segment" />
              <TimeInputSegment v-else :segment="segment">:</TimeInputSegment>
            </template>
          </TimeInput>
        </Field>

        <div class="w-64">
          <DatePicker default-value="2026-10-16" month-format="short">
            <DatePickerInput aria-label="到期日" />
            <DatePickerClear aria-label="清除日期"><XIcon /></DatePickerClear>
            <DatePickerTrigger aria-label="选择日期"><ChevronDownIcon /></DatePickerTrigger>
            <DatePickerContent>
              <CalendarPrevious aria-label="上个月"><ChevronLeftIcon /></CalendarPrevious>
              <CalendarHeading />
              <CalendarNext aria-label="下个月"><ChevronRightIcon /></CalendarNext>
              <CalendarGrid>
                <CalendarWeekdays v-slot="{ index }">
                  <CalendarWeekday :index="index" />
                </CalendarWeekdays>
                <CalendarWeeks v-slot="{ cell }">
                  <CalendarDay :value="cell.date">{{ dayNumber(cell.date) }}</CalendarDay>
                </CalendarWeeks>
              </CalendarGrid>
            </DatePickerContent>
          </DatePicker>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="ColorPicker · 画布 / 通道 / 吸管 / 预设" note="OKLCH 空间用 AreaCanvas 逐像素绘制；ChannelInput 按人读的单位编辑；EyeDropper 在不支持的浏览器里自己禁用" stack>
      <div class="w-56">
        <ColorPicker aria-label="品牌色" space="oklch" format="hex" default-value="#0ea5e9">
          <ColorPickerArea>
            <ColorPickerAreaCanvas />
            <ColorPickerAreaThumb />
          </ColorPickerArea>
          <ColorPickerSwatches aria-label="预设颜色">
            <ColorPickerSwatchItem v-for="preset in presets" :key="preset" :value="preset" />
          </ColorPickerSwatches>
          <div class="flex items-center gap-1">
            <ColorPickerChannelInput channel="lightness" class="w-14" aria-label="亮度" />
            <ColorPickerChannelInput channel="chroma" class="w-14" aria-label="彩度" />
            <ColorPickerChannelInput channel="hue" class="w-14" aria-label="色相" />
            <ColorPickerEyeDropper aria-label="从屏幕取色"><PipetteIcon /></ColorPickerEyeDropper>
          </div>
        </ColorPicker>
      </div>
    </DemoCard>

    <DemoCard name="TokenInput · 自定义 token" note="#token 槽自己画 token；TokenInputToken 暴露 data-token-type / data-pending，TokenInputTokenRemove 只是指针入口，键盘仍用 Backspace" stack>
      <div class="w-full max-w-md">
        <TokenInput :default-value="draftTokens">
          <template #token="{ token }">
            <TokenInputToken class="inline-flex items-center gap-1 rounded px-1 text-[11px]" style="background: var(--ui-muted)">
              <FileIcon />
              {{ token.label }}
              <TokenInputTokenRemove class="inline-flex" aria-hidden="true"><XIcon /></TokenInputTokenRemove>
            </TokenInputToken>
          </template>
          <TokenInputEditor aria-label="提示词" />
        </TokenInput>
      </div>
    </DemoCard>

    <DemoCard name="Tabs · 指示器 / 图标；Tree · 复选框 / 数据" note="TabsIndicator 读 --active-tab-* 变量画滑块；Tree 的 checkable 让 TreeItemCheckbox 接管勾选，TreeItems 则按数据生成整棵树" stack>
      <div class="flex flex-wrap items-start gap-8">
        <Tabs default-value="account" class="w-72">
          <TabsList class="relative" aria-label="设置">
            <TabsTab value="account"><TabsTabIcon><UserIcon /></TabsTabIcon>资料</TabsTab>
            <TabsTab value="billing"><TabsTabIcon><FileIcon /></TabsTabIcon>账单</TabsTab>
            <TabsIndicator />
          </TabsList>
          <TabsPanel value="account" class="pt-3 text-xs" style="color: var(--ui-muted-foreground)">
            这里改名字、头像和简介。
          </TabsPanel>
          <TabsPanel value="billing" class="pt-3 text-xs" style="color: var(--ui-muted-foreground)">
            下个账期在 12 月 1 日。
          </TabsPanel>
        </Tabs>

        <div class="w-64">
          <Tree checkable aria-label="项目文件（手写）" :default-expanded="['src']">
            <TreeItem value="src">
              <TreeItemLabel>
                <TreeItemIndicator />
                <TreeItemCheckbox />
                src
              </TreeItemLabel>
              <TreeGroup>
                <TreeItem value="src/index.ts">
                  <TreeItemLabel><TreeItemCheckbox />index.ts</TreeItemLabel>
                </TreeItem>
                <TreeItem value="src/router.ts">
                  <TreeItemLabel><TreeItemCheckbox />router.ts</TreeItemLabel>
                </TreeItem>
              </TreeGroup>
            </TreeItem>
          </Tree>
          <Tree checkable :items="treeData" aria-label="项目文件（数据）" :default-expanded="['src']" class="mt-3">
            <TreeItems :items="treeData" />
          </Tree>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="ScrollArea · 角落 / 回到底部" note="两轴都开时 ScrollAreaCorner 填住右下角；stick-to-end 像聊天一样贴底，ScrollToEnd 只在离开底部时可点" stack>
      <ScrollArea stick-to-end style="height: 9rem; width: 20rem" class="relative">
        <ScrollAreaViewport role="region" aria-label="发布说明">
          <ScrollAreaContent>
            <p
              v-for="index in 14"
              :key="index"
              class="w-[34rem] text-xs"
              style="color: var(--ui-muted-foreground)"
            >
              第 {{ index }} 条：修掉了弹层在窄屏下的偏移，顺便把焦点环做得更明显，也补了一版滚动条末端提示。
            </p>
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollToEnd
          class="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border px-2 py-0.5 text-[10px]"
          style="border-color: var(--ui-border); background: var(--ui-background); color: var(--ui-foreground)"
        >
          回到底部
        </ScrollAreaScrollToEnd>
        <ScrollAreaScrollbar orientation="vertical"><ScrollAreaThumb /></ScrollAreaScrollbar>
        <ScrollAreaScrollbar orientation="horizontal"><ScrollAreaThumb /></ScrollAreaScrollbar>
        <ScrollAreaCorner />
      </ScrollArea>
    </DemoCard>

    <DemoCard name="NavigationMenu · Viewport / Indicator / LinkIcon" note="Viewport 统一承接当前面板，按 --viewport-width/height 过渡；Indicator 用 --active-item-* 贴住当前项；LinkIcon 不进链接名" stack>
      <NavigationMenu aria-label="站内导航" class="relative">
        <NavigationMenuList>
          <NavigationMenuItem value="guides">
            <NavigationMenuTrigger>指南</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div class="flex w-56 flex-col gap-1 p-3">
                <NavigationMenuLink href="#parts">
                  <NavigationMenuLinkIcon><FileIcon /></NavigationMenuLinkIcon>
                  快速开始
                </NavigationMenuLink>
                <NavigationMenuLink href="#parts">
                  <NavigationMenuLinkIcon><FolderIcon /></NavigationMenuLinkIcon>
                  目录
                </NavigationMenuLink>
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem value="reference">
            <NavigationMenuTrigger>参考</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div class="flex w-56 flex-col gap-1 p-3">
                <NavigationMenuLink href="#parts">API</NavigationMenuLink>
                <NavigationMenuLink href="#parts">无障碍</NavigationMenuLink>
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
        <NavigationMenuIndicator />
        <NavigationMenuViewport />
      </NavigationMenu>
    </DemoCard>

    <DemoCard name="Drawer · 把手 / 快捷键" note="DrawerHandle 可拖可点，配合 snap-points 分段停靠；DrawerShortcut 跟着 trigger 的 shortcut 显示平台按键" stack>
      <Drawer :snap-points="[0.4, 0.85]" :default-snap-point="0.4">
        <DrawerTrigger shortcut="mod+j">打开面板<DrawerShortcut /></DrawerTrigger>
        <DrawerBackdrop />
        <DrawerContent>
          <DrawerHandle aria-label="拖动调整高度" />
          <DrawerTitle>附近的地点</DrawerTitle>
          <DrawerDescription>拖动把手或按它，展开更多。</DrawerDescription>
          <div class="mt-3 flex justify-end"><DrawerClose>关闭</DrawerClose></div>
        </DrawerContent>
      </Drawer>
    </DemoCard>

    <DemoCard name="Toast · 操作 / 关闭" note="cancel 决定关闭按钮的文字与回调；ToastAction 读同一份 action 元数据，主按钮观感由 data-variant 决定" stack>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium"
          style="border: 1px solid var(--ui-input); background: var(--ui-background); color: var(--ui-foreground)"
          @click="
            localToast('消息已归档', {
              action: { label: '撤销', onAction: () => localToast('已恢复') },
              cancel: { label: '关闭', onCancel: () => {} },
            })
          "
        >
          归档（带撤销）
        </button>
      </div>
      <ToastRegion :toaster="localToast">
        <template #default="{ toast: item }">
          <Toast>
            <ToastTitle />
            <ToastDescription />
            <ToastClose v-if="item.cancel" :action="item.cancel.onCancel">{{ item.cancel.label }}</ToastClose>
            <ToastAction data-variant="solid" />
          </Toast>
        </template>
      </ToastRegion>
    </DemoCard>

    <DemoCard name="浮层 · 快捷键 / 箭头" note="Shortcut 放进 trigger 或内容里；Arrow 会跟着 data-side 换边，三角由本页样式补，因为默认皮肤不画箭头" stack>
      <div class="flex flex-wrap items-center gap-3">
        <Dialog>
          <DialogTrigger shortcut="mod+j">新建联系人<DialogShortcut /></DialogTrigger>
          <DialogBackdrop />
          <DialogContent>
            <DialogTitle>新建联系人</DialogTitle>
            <DialogDescription>按 ⌘J / Ctrl+J 也能打开。</DialogDescription>
            <div class="mt-4 flex justify-end"><DialogClose>关闭</DialogClose></div>
          </DialogContent>
        </Dialog>

        <AlertDialog>
          <AlertDialogTrigger shortcut="mod+shift+h">清空历史<AlertDialogShortcut /></AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent>
            <AlertDialogTitle>清空浏览历史？</AlertDialogTitle>
            <AlertDialogDescription>此操作无法撤销。</AlertDialogDescription>
            <div class="mt-4 flex justify-end gap-2">
              <AlertDialogClose>取消</AlertDialogClose>
              <AlertDialogClose value="confirm">清空</AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>

        <Popover>
          <PopoverTrigger shortcut="mod+i">邀请<PopoverShortcut /></PopoverTrigger>
          <PopoverContent side="bottom" :side-offset="10" :arrow-padding="12" class="overflow-visible">
            <PopoverArrow />
            <PopoverTitle>邀请成员</PopoverTitle>
            <PopoverDescription>对方会收到一封加入邮件。</PopoverDescription>
          </PopoverContent>
        </Popover>

        <Tooltip shortcut="mod+s">
          <TooltipTrigger>保存</TooltipTrigger>
          <TooltipContent class="overflow-visible">保存当前改动<TooltipShortcut /><TooltipArrow /></TooltipContent>
        </Tooltip>

        <HoverCard>
          <HoverCardTrigger href="#parts">@hollis</HoverCardTrigger>
          <HoverCardContent class="overflow-visible">
            <HoverCardArrow />
            <p class="text-xs font-medium">Hollis Grant</p>
            <p class="mt-1 text-[11px]" style="color: var(--ui-muted-foreground)">支付团队的 design engineer。</p>
          </HoverCardContent>
        </HoverCard>
      </div>
    </DemoCard>

    <DemoCard name="Carousel · 指示器 / 播放开关" note="指示器是一组 tab，方向键切换、Home/End 到两端；PlayToggle 的可访问名从 playing 状态里取" stack>
      <Carousel aria-label="图片" default-playing :interval="4000" class="max-w-md">
        <CarouselPlayToggle v-slot="{ state }" class="text-[11px]" style="color: var(--ui-muted-foreground)">
          {{ state.playing ? "暂停" : "播放" }}
        </CarouselPlayToggle>
        <CarouselViewport class="mt-2">
          <CarouselContent>
            <CarouselItem v-for="index in 4" :key="index">
              <div
                class="flex h-20 items-center justify-center text-xs"
                style="background: var(--ui-muted); color: var(--ui-muted-foreground); border-radius: var(--ui-radius)"
              >
                第 {{ index }} 张
              </div>
            </CarouselItem>
          </CarouselContent>
        </CarouselViewport>
        <CarouselIndicatorGroup aria-label="选择图片" class="mt-2 justify-center">
          <CarouselIndicator v-for="index in 4" :key="index" :page="index" :aria-label="`第 ${index} 张`" />
        </CarouselIndicatorGroup>
      </Carousel>
    </DemoCard>

    <DemoCard name="ImageCropper · 网格 / 缩放 / 旋转 / 翻转" note="Grid 放进 Selection 里做三分线；Zoom 是视口里的数字输入；Rotate / Flip 是按钮，键盘 R 与 Shift+R 也能转" stack>
      <div class="w-72">
        <ImageCropper aria-label="封面图" :src="hero" :aspect-ratio="3">
          <ImageCropperViewport style="height: 11rem">
            <ImageCropperZoom class="absolute right-2 top-2 w-16" />
            <ImageCropperImage alt="封面图" />
            <ImageCropperSelection>
              <ImageCropperGrid />
            </ImageCropperSelection>
            <ImageCropperHandle position="nw" />
            <ImageCropperHandle position="se" />
          </ImageCropperViewport>
          <div class="mt-2 flex flex-wrap gap-2">
            <ImageCropperRotate>旋转</ImageCropperRotate>
            <ImageCropperFlip>水平翻转</ImageCropperFlip>
            <ImageCropperFlip direction="vertical">垂直翻转</ImageCropperFlip>
          </div>
        </ImageCropper>
      </div>
    </DemoCard>

    <DemoCard name="Waterfall · 表头 / 轴 / 刻度 / 标记 / 指示器 / 单元格" note="--waterfall-start/size 给条定位，--waterfall-tick/mark 给刻度定位；Indicator 是分支的展开箭头；默认皮肤不含瀑布图几何，这里用本页样式补" stack>
      <div class="w-full max-w-xl">
        <Waterfall aria-label="网络请求" :items="spans" :default-expanded="['document']" class="parts-waterfall">
          <WaterfallHeaderRow>
            <WaterfallColumnHeader>资源</WaterfallColumnHeader>
            <WaterfallColumnHeader>
              <WaterfallAxis :max-ticks="4">
                <WaterfallTick v-for="tick in [0, 200, 400, 600, 800]" :key="tick" :time="tick" />
              </WaterfallAxis>
              <WaterfallMark :time="610" />
            </WaterfallColumnHeader>
            <WaterfallColumnHeader>耗时</WaterfallColumnHeader>
          </WaterfallHeaderRow>
          <WaterfallRow v-for="span in spans" :key="span.value" :value="span.value">
            <WaterfallRowHeader>
              <WaterfallIndicator v-if="span.children">›</WaterfallIndicator>
              {{ span.label }}
            </WaterfallRowHeader>
            <WaterfallBar />
            <WaterfallCell>{{ span.duration }} ms</WaterfallCell>
          </WaterfallRow>
          <WaterfallRow value="app-css">
            <WaterfallRowHeader>app.css</WaterfallRowHeader>
            <WaterfallBar />
            <WaterfallCell>120 ms</WaterfallCell>
          </WaterfallRow>
        </Waterfall>
      </div>
    </DemoCard>
  </section>
</template>

<style>
/* 弹层箭头：默认皮肤不画，这里用 --arrow-offset 摆一个纯色三角。 */
:is(
  [data-slot="select-arrow"],
  [data-slot="combobox-arrow"],
  [data-slot="autocomplete-arrow"],
  [data-slot="popover-arrow"],
  [data-slot="hover-card-arrow"],
  [data-slot="tooltip-arrow"]
) {
  position: absolute;
  width: 12px;
  height: 6px;
  background: var(--ui-background);
  pointer-events: none;
}

[data-slot="tooltip-arrow"] {
  background: var(--ui-foreground);
}

:is([data-slot="select-arrow"], [data-slot="combobox-arrow"], [data-slot="autocomplete-arrow"], [data-slot="popover-arrow"], [data-slot="hover-card-arrow"], [data-slot="tooltip-arrow"])[data-side="bottom"] {
  top: -5px;
  left: var(--arrow-offset, 50%);
  translate: -50% 0;
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
}

:is([data-slot="select-arrow"], [data-slot="combobox-arrow"], [data-slot="autocomplete-arrow"], [data-slot="popover-arrow"], [data-slot="hover-card-arrow"], [data-slot="tooltip-arrow"])[data-side="top"] {
  bottom: -5px;
  left: var(--arrow-offset, 50%);
  translate: -50% 0;
  clip-path: polygon(0 0, 100% 0, 50% 100%);
}

:is([data-slot="select-arrow"], [data-slot="combobox-arrow"], [data-slot="autocomplete-arrow"], [data-slot="popover-arrow"], [data-slot="hover-card-arrow"], [data-slot="tooltip-arrow"])[data-side="left"] {
  right: -5px;
  top: var(--arrow-offset, 50%);
  width: 6px;
  height: 12px;
  translate: 0 -50%;
  clip-path: polygon(0 0, 100% 50%, 0 100%);
}

:is([data-slot="select-arrow"], [data-slot="combobox-arrow"], [data-slot="autocomplete-arrow"], [data-slot="popover-arrow"], [data-slot="hover-card-arrow"], [data-slot="tooltip-arrow"])[data-side="right"] {
  left: -5px;
  top: var(--arrow-offset, 50%);
  width: 6px;
  height: 12px;
  translate: 0 -50%;
  clip-path: polygon(100% 0, 100% 100%, 0 50%);
}

/* Tabs 指示器：位置全部来自组件量出来的变量。 */
[data-slot="tabs-indicator"] {
  position: absolute;
  bottom: 0;
  left: var(--active-tab-left);
  width: var(--active-tab-width);
  height: 2px;
  border-radius: 2px;
  background: var(--ui-primary);
  transition: left 180ms ease, width 180ms ease;
}

/* NavigationMenu 的视口和指示器。 */
[data-slot="navigation-menu-viewport"] {
  width: var(--viewport-width);
  height: var(--viewport-height);
  overflow: hidden;
  transition: width 200ms ease, height 200ms ease, left 200ms ease, top 200ms ease;
}

[data-slot="navigation-menu-viewport"] > [data-slot="navigation-menu-content"] {
  position: absolute;
  top: 0;
  inset-inline-start: 0;
}

[data-slot="navigation-menu-indicator"] {
  position: absolute;
  left: var(--active-item-left);
  bottom: var(--active-item-bottom);
  width: var(--active-item-width);
  height: 2px;
  background: var(--ui-primary);
  opacity: 0;
  transition: left 180ms ease, width 180ms ease, opacity 180ms ease;
}

[data-slot="navigation-menu-indicator"][data-visible] {
  opacity: 1;
}

/* ScrollArea 的角落与“回到底部”。 */
[data-slot="scroll-area-corner"] {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 12px;
  height: 12px;
  background: var(--ui-background);
}

[data-slot="scroll-area-scroll-to-end"]:not([data-visible]) {
  opacity: 0;
  pointer-events: none;
}

/* Waterfall 的几何：默认皮肤不含这套版式。 */
.parts-waterfall {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.parts-waterfall :is([data-slot="waterfall-header-row"], [data-slot="waterfall-row"]) {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr) 4rem;
  align-items: center;
  gap: 0.5rem;
  min-height: 1.75rem;
}

.parts-waterfall [data-slot="waterfall-row-header"] {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding-inline-start: calc((var(--waterfall-level, 1) - 1) * 1rem);
  font-size: 12px;
}

.parts-waterfall [data-slot="waterfall-cell"] {
  font-size: 11px;
  color: var(--ui-muted-foreground);
}

.parts-waterfall [data-slot="waterfall-bar"] {
  width: var(--waterfall-size, 0%);
  min-width: 2px;
  height: 0.875rem;
  margin-inline-start: var(--waterfall-start, 0%);
  border-radius: 999px;
  background: var(--ui-primary);
}

.parts-waterfall [data-slot="waterfall-column-header"] {
  position: relative;
  min-height: 1.25rem;
  font-size: 10px;
  color: var(--ui-muted-foreground);
}

.parts-waterfall [data-slot="waterfall-axis"] {
  position: relative;
  height: 1.25rem;
  border-bottom: 1px solid var(--ui-border);
}

.parts-waterfall [data-slot="waterfall-tick"] {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--waterfall-tick);
  border-left: 1px solid var(--ui-border);
  font-size: 9px;
  color: var(--ui-muted-foreground);
  padding-inline-start: 2px;
}

.parts-waterfall [data-slot="waterfall-mark"] {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--waterfall-mark);
  border-left: 1px dashed var(--ui-muted-foreground);
}
</style>
