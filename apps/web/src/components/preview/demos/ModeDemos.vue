<script setup lang="ts">
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@ui-sdk/vue/accordion"
import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "@ui-sdk/vue/calendar"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/vue/checkbox"
import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@ui-sdk/vue/combobox"
import { DateInput } from "@ui-sdk/vue/date-input"
import {
  DatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerPreset,
  DatePickerTrigger,
} from "@ui-sdk/vue/date-picker"
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/vue/drawer"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import { Input } from "@ui-sdk/vue/input"
import { Listbox, ListboxItem, ListboxItemIndicator } from "@ui-sdk/vue/listbox"
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/vue/select"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/vue/slider"
import { Textarea } from "@ui-sdk/vue/textarea"
import { TimeInput } from "@ui-sdk/vue/time-input"
import { ref } from "vue"
import DemoCard from "../DemoCard.vue"

/** 同一批选项给 Select / Combobox 共用。 */
const stacks = [
  { value: "vue", label: "Vue" },
  { value: "react", label: "React" },
  { value: "svelte", label: "Svelte" },
  { value: "solid", label: "Solid" },
]
const stackLabel = (value: string) => stacks.find((stack) => stack.value === value)?.label ?? value

/** 日历/日期弹层的日号：默认 label 是 Intl 的「7日」，这里只要数字。 */
const dayNumber = (iso: string) => Number(iso.slice(8))

/** 多选日历的当前值，显示在卡片里，方便看出 mode="multiple" 的数组语义。 */
const pickedDays = ref<string[]>(["2026-10-07", "2026-10-12", "2026-10-20"])
const onPickedDays = (value: unknown) => {
  pickedDays.value = Array.isArray(value) ? (value as string[]) : []
}

/** Drawer 的四个方向；prevent-edge-swipe 只给左右，免得挡住 iOS 边缘手势。 */
const drawerSides = [
  { side: "top", label: "从上", title: "通知", description: "今天的 3 条消息都在这里。" },
  { side: "right", label: "从右", title: "购物车", description: "2 件商品，共 ¥84。" },
  { side: "bottom", label: "从下", title: "分享", description: "把这一页发给同事。" },
  { side: "left", label: "从左", title: "目录", description: "跳到文档的某一节。" },
] as const
</script>

<template>
  <section id="modes" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4 pt-8">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">模式与状态</h2>
      <p class="text-xs" style="color: var(--ui-muted-foreground)">
        不是新组件，而是同一批组件的另一面：多选、区间、半选、只读、越界、弹出方向。改的都是 prop，样式仍来自同一套 --ui-* 变量。
      </p>
    </header>

    <DemoCard name="Select · 多选" note="multiple 后值变数组、选中不关列表；长选择用 labels 汇总" stack>
      <Select multiple :default-value="['viewer', 'editor']" placeholder="选择角色">
        <SelectTrigger class="w-64" aria-label="选择角色，可多选">
          <SelectValue v-slot="{ state }">
            {{ state.placeholder ? "选择角色" : state.labels.join("、") }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="viewer">
            只读
            <SelectItemIndicator />
          </SelectItem>
          <SelectItem value="editor">
            编辑
            <SelectItemIndicator />
          </SelectItem>
          <SelectItem value="admin">
            管理员
            <SelectItemIndicator />
          </SelectItem>
          <SelectItem value="owner" disabled>
            所有者（不可指派）
            <SelectItemIndicator />
          </SelectItem>
        </SelectContent>
      </Select>
    </DemoCard>

    <DemoCard name="Select · 禁用 / 只读" note="禁用连焦点都没有；只读能聚焦、能提交，但改不了值" stack>
      <div class="flex flex-wrap items-end gap-4">
        <Field class="w-48">
          <FieldLabel>禁用</FieldLabel>
          <Select disabled placeholder="不可用">
            <SelectTrigger class="w-full" aria-label="禁用的选择">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="a">选项 A</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field class="w-48">
          <FieldLabel>只读</FieldLabel>
          <Select read-only default-value="editor">
            <SelectTrigger class="w-full" aria-label="只读的选择">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="viewer">只读</SelectItem>
              <SelectItem value="editor">编辑</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
    </DemoCard>

    <DemoCard name="Combobox · 多选" note="值渲染成 chip；皮肤没给 chip 写样式，这里用 Tailwind + 变量补" stack>
      <div class="w-80">
        <Combobox multiple :default-value="['vue', 'react']" :item-to-label="stackLabel">
          <div class="flex flex-col gap-1">
            <ComboboxLabel class="text-[11px]" style="color: var(--ui-muted-foreground)">技术栈</ComboboxLabel>
            <div class="flex items-center gap-1">
              <ComboboxChips
                class="flex min-h-8 flex-1 flex-wrap items-center gap-1 rounded-md border p-1"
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
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </ComboboxChipRemove>
                  </ComboboxChip>
                </ComboboxValue>
                <ComboboxInput class="min-w-20 flex-1 text-xs" placeholder="添加…" aria-label="添加技术栈" />
              </ComboboxChips>
              <ComboboxTrigger aria-label="展开技术栈" />
            </div>
          </div>
          <ComboboxContent>
            <ComboboxEmpty>没有匹配项</ComboboxEmpty>
            <ComboboxList>
              <ComboboxItem v-for="stack in stacks" :key="stack.value" :value="stack.value" :label="stack.label">
                {{ stack.label }}
                <ComboboxItemIndicator />
              </ComboboxItem>
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </DemoCard>

    <DemoCard name="Listbox · 多选" note="Shift 连选一段、Ctrl/⌘+A 全选；方向键只移动焦点不改值" stack>
      <Listbox multiple :default-value="['basil', 'olive']" aria-label="配料，可多选" class="w-56">
        <ListboxItem value="basil">
          罗勒
          <ListboxItemIndicator />
        </ListboxItem>
        <ListboxItem value="olive">
          橄榄
          <ListboxItemIndicator />
        </ListboxItem>
        <ListboxItem value="chili">
          辣椒
          <ListboxItemIndicator />
        </ListboxItem>
        <ListboxItem value="onion">
          洋葱
          <ListboxItemIndicator />
        </ListboxItem>
      </Listbox>
    </DemoCard>

    <DemoCard name="Date Picker · 区间" note="mode=range 用两个输入；两个月要自己放 offset=1 的 grid，两端都选了才成值" stack>
      <div class="w-[19rem] [&_[data-slot=date-picker]]:w-full">
        <DatePicker
          mode="range"
          :months="2"
          month-format="short"
          page-by="page"
          :min-days="2"
          :default-value="['2026-10-12', '2026-10-16']"
        >
          <div class="flex items-center gap-1">
            <DatePickerInput aria-label="入住日期" placeholder="入住" />
            <DatePickerInput end aria-label="退房日期" placeholder="退房" />
            <DatePickerTrigger aria-label="选择日期区间" />
          </div>
          <DatePickerContent>
            <CalendarPrevious aria-label="上个月">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </CalendarPrevious>
            <CalendarHeading />
            <CalendarNext aria-label="下个月">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </CalendarNext>
            <div class="flex justify-center gap-3">
              <CalendarGrid :offset="0">
                <CalendarWeekdays v-slot="{ index }">
                  <CalendarWeekday :index="index" />
                </CalendarWeekdays>
                <CalendarWeeks v-slot="{ cell }">
                  <CalendarDay :value="cell.date">{{ dayNumber(cell.date) }}</CalendarDay>
                </CalendarWeeks>
              </CalendarGrid>
              <CalendarGrid :offset="1">
                <CalendarWeekdays v-slot="{ index }">
                  <CalendarWeekday :index="index" />
                </CalendarWeekdays>
                <CalendarWeeks v-slot="{ cell }">
                  <CalendarDay :value="cell.date">{{ dayNumber(cell.date) }}</CalendarDay>
                </CalendarWeeks>
              </CalendarGrid>
            </div>
            <div class="flex flex-wrap justify-center gap-1">
              <DatePickerPreset :value="['2026-10-10', '2026-10-16']">近 7 天</DatePickerPreset>
              <DatePickerPreset :value="['2026-10-01', '2026-10-31']">本月</DatePickerPreset>
            </div>
          </DatePickerContent>
        </DatePicker>
      </div>
    </DemoCard>

    <DemoCard name="Calendar · 多选" note="mode=multiple 逐个切换，值是排好序的数组；Escape 取消未完成的区间" stack>
      <div class="flex flex-wrap items-start gap-6">
        <div class="w-fit">
          <Calendar mode="multiple" :value="pickedDays" @update:value="onPickedDays" month-format="short">
            <div class="mb-2 flex items-center gap-2">
              <CalendarPrevious aria-label="上个月">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </CalendarPrevious>
              <CalendarHeading class="text-xs font-medium" />
              <CalendarNext aria-label="下个月">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </CalendarNext>
            </div>
            <CalendarGrid>
              <CalendarWeekdays v-slot="{ index }">
                <CalendarWeekday :index="index" />
              </CalendarWeekdays>
              <CalendarWeeks v-slot="{ cell }">
                <CalendarDay :value="cell.date">{{ dayNumber(cell.date) }}</CalendarDay>
              </CalendarWeeks>
            </CalendarGrid>
          </Calendar>
        </div>
        <output class="text-[11px] leading-relaxed" style="color: var(--ui-muted-foreground)">
          已选 {{ pickedDays.length }} 天<br />
          {{ pickedDays.join("、") || "无" }}
        </output>
      </div>
    </DemoCard>

    <DemoCard name="Date Input · 越界 / 只读" note="超出 min/max 就 data-invalid，表单不提交；只读仍可聚焦和提交" stack>
      <div class="flex flex-wrap items-start gap-4">
        <Field class="w-44" :invalid="true">
          <FieldLabel>越界日期</FieldLabel>
          <DateInput min="2026-01-01" max="2026-12-31" default-value="2027-05-01" />
          <FieldError>日期需要落在 2026 年内</FieldError>
        </Field>
        <Field class="w-44">
          <FieldLabel>只读</FieldLabel>
          <DateInput default-value="2026-11-02" read-only />
          <FieldDescription>能读、能提交，改不了</FieldDescription>
        </Field>
      </div>
    </DemoCard>

    <DemoCard name="Time Input · 时钟与精度" note="值永远是 24 小时制；hour-cycle 只改显示，granularity 改段数" stack>
      <div class="flex flex-wrap items-end gap-4">
        <Field class="w-40">
          <FieldLabel>12 小时</FieldLabel>
          <!-- 皮肤把 dayPeriod 段定死成 2.6ch（按 AM/PM 量的），中文「下午」≈ 4ch 会被裁成一个「下」；
               这里用 Tailwind 把这一段放宽到 5ch，字号和配色仍走变量。 -->
          <div class="[&_[data-type=dayPeriod]]:w-[5ch]">
            <TimeInput :hour-cycle="12" default-value="18:45" />
          </div>
        </Field>
        <Field class="w-40">
          <FieldLabel>24 小时</FieldLabel>
          <TimeInput :hour-cycle="24" default-value="18:45" />
        </Field>
        <Field class="w-44">
          <FieldLabel>到秒</FieldLabel>
          <TimeInput granularity="second" :hour-cycle="24" default-value="18:45:30" />
        </Field>
        <Field class="w-32">
          <FieldLabel>只要小时</FieldLabel>
          <TimeInput granularity="hour" default-value="18:00" />
        </Field>
      </div>
    </DemoCard>

    <DemoCard name="Checkbox · 半选 / 禁用" note="半选是 aria-checked=mixed；禁用的组里，已选值仍然提交" stack>
      <div class="flex flex-wrap items-center gap-5">
        <label class="flex items-center gap-2 text-xs">
          <Checkbox default-checked="indeterminate">
            <CheckboxIndicator aria-hidden="true" />
          </Checkbox>
          部分选中
        </label>
        <label class="flex items-center gap-2 text-xs">
          <Checkbox disabled>
            <CheckboxIndicator aria-hidden="true" />
          </Checkbox>
          禁用未选
        </label>
        <label class="flex items-center gap-2 text-xs">
          <Checkbox disabled default-checked>
            <CheckboxIndicator aria-hidden="true" />
          </Checkbox>
          禁用已选
        </label>
        <CheckboxGroup disabled :value="['photos']" aria-label="备份文件夹，已禁用" class="flex flex-wrap gap-4">
          <label v-for="folder in ['photos', 'docs']" :key="folder" class="flex items-center gap-2 text-xs">
            <Checkbox :value="folder">
              <CheckboxIndicator aria-hidden="true" />
            </Checkbox>
            {{ folder }}
          </label>
        </CheckboxGroup>
      </div>
    </DemoCard>

    <DemoCard name="Input / Textarea · 无效 / 只读" note="Field invalid 会立刻给控件 aria-invalid 并显示错误文案" stack>
      <div class="flex flex-wrap items-start gap-4">
        <Field class="w-60" :invalid="true">
          <FieldLabel>邮箱</FieldLabel>
          <Input value="not-an-email" />
          <FieldError>请输入有效的邮箱地址</FieldError>
        </Field>
        <Field class="w-60">
          <FieldLabel>只读</FieldLabel>
          <Input value="已锁定" read-only />
          <FieldDescription>随表单提交，改不了</FieldDescription>
        </Field>
        <Field class="w-60" :invalid="true">
          <FieldLabel>备注</FieldLabel>
          <Textarea value="太短" />
          <FieldError>至少写 10 个字</FieldError>
        </Field>
      </div>
    </DemoCard>

    <DemoCard name="Slider · 双端区间 / 禁用" note="数组值给几个 thumb 就几个可拖点；皮肤不给禁用态置灰，这里补一层 opacity" stack>
      <div class="flex flex-wrap items-start gap-8">
        <div class="w-64">
          <Slider
            aria-label="折扣区间"
            :default-value="[25, 60]"
            :step="5"
            :format="{ style: 'unit', unit: 'percent' }"
          >
            <SliderValue class="text-[11px]" style="color: var(--ui-muted-foreground)" />
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb :index="0" aria-label="最低" />
                <SliderThumb :index="1" aria-label="最高" />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
        <div class="w-64 opacity-60">
          <Slider aria-label="禁用区间示例" :default-value="[20, 80]" :step="10" disabled>
            <SliderValue class="text-[11px]" style="color: var(--ui-muted-foreground)" />
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb :index="0" aria-label="禁用下限" />
                <SliderThumb :index="1" aria-label="禁用上限" />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="Accordion · 多项展开" note="multiple 之后开一个不影响另一个；不加就是手风琴" stack>
      <Accordion multiple aria-label="常见问题，可多项展开" :default-value="['shipping', 'returns']" class="w-80">
        <AccordionItem value="shipping">
          <AccordionHeader>
            <AccordionTrigger>配送要多久？</AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel class="text-xs" style="color: var(--ui-muted-foreground)">
            一般 5 到 7 个工作日，偏远地区多一天。
          </AccordionPanel>
        </AccordionItem>
        <AccordionItem value="returns">
          <AccordionHeader>
            <AccordionTrigger>可以退货吗？</AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel class="text-xs" style="color: var(--ui-muted-foreground)">
            签收 30 天内可以退，吊牌别拆。
          </AccordionPanel>
        </AccordionItem>
        <AccordionItem value="invoice">
          <AccordionHeader>
            <AccordionTrigger>能开发票吗？</AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel class="text-xs" style="color: var(--ui-muted-foreground)">
            订单完成后在「我的订单」里申请，电子票当天开出。
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
    </DemoCard>

    <DemoCard name="Drawer · 四个方向" note="side 决定从哪条边出来；左右两条顺手挡掉 iOS 边缘手势" stack>
      <Drawer
        v-for="{ side, label, title, description } in drawerSides"
        :key="side"
        :side="side"
        :prevent-edge-swipe="side === 'left' || side === 'right'"
      >
        <DrawerTrigger>{{ label }}</DrawerTrigger>
        <DrawerBackdrop />
        <DrawerContent>
          <div class="flex flex-col gap-1">
            <DrawerTitle>{{ title }}</DrawerTitle>
            <DrawerDescription>{{ description }}</DrawerDescription>
          </div>
          <div class="mt-4 flex justify-end">
            <DrawerClose>关闭</DrawerClose>
          </div>
        </DrawerContent>
      </Drawer>
    </DemoCard>
  </section>
</template>
