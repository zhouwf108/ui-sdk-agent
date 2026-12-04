<script setup lang="ts">
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteLabel,
  AutocompleteList,
} from "@ui-sdk/vue/autocomplete"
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
  CalendarMonthSelect,
  CalendarYearSelect,
} from "@ui-sdk/vue/calendar"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/vue/checkbox"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
} from "@ui-sdk/vue/color-picker"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@ui-sdk/vue/combobox"
import { DateInput } from "@ui-sdk/vue/date-input"
import {
  DatePicker,
  DatePickerContent,
  DatePickerHint,
  DatePickerInput,
  DatePickerTrigger,
} from "@ui-sdk/vue/date-picker"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/vue/field"
import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from "@ui-sdk/vue/file-input"
import { Input, InputClear, InputGroup } from "@ui-sdk/vue/input"
import { Label } from "@ui-sdk/vue/label"
import { Listbox, ListboxItem, ListboxItemIndicator } from "@ui-sdk/vue/listbox"
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/vue/number-input"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@ui-sdk/vue/otp-input"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/vue/password-input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/vue/radio"
import { Rating } from "@ui-sdk/vue/rating"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectList,
  SelectScrollDownArrow,
  SelectScrollUpArrow,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/vue/select"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/vue/slider"
import { Switch, SwitchThumb } from "@ui-sdk/vue/switch"
import { Textarea } from "@ui-sdk/vue/textarea"
import { TimeInput } from "@ui-sdk/vue/time-input"
import { TokenInput, TokenInputEditor, type TokenInputValue } from "@ui-sdk/vue/token-input"
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuInput,
  TriggerMenuItem,
  TriggerMenuList,
} from "@ui-sdk/vue/trigger-menu"
import { ref } from "vue"
import DemoCard from "../DemoCard.vue"

const stacks = ref<string[]>(["vue"])

// 滚动箭头的示例需要「列表比弹层高」才看得出来，所以给一长串城市。
const cities = [
  "北京", "上海", "广州", "深圳", "杭州", "成都", "重庆", "武汉",
  "西安", "南京", "苏州", "长沙", "郑州", "天津", "青岛", "大连",
  "厦门", "昆明", "合肥", "福州", "哈尔滨", "沈阳", "济南", "南宁",
]

// CalendarDay 的默认文案来自 Intl 的 { day: "numeric" }，zh-CN 下是「16日」。
// 想要纯数字（如生日格）就给 CalendarDay 传内容，自绘日号，aria-label 仍由组件给完整日期。
const dayNumber = (iso: string) => Number(iso.slice(8))

// CalendarMonthSelect / CalendarYearSelect 是原生 select，皮肤没有内置外观，按主题变量补一层。
const selectSkin =
  "height: 1.75rem; border: 1px solid var(--ui-input); background: var(--ui-background); color: var(--ui-foreground)"

const draft: TokenInputValue = [
  "解释一下 ",
  { type: "file", value: "src/router.ts", label: "router.ts" },
]
</script>

<template>
  <section id="forms" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4 pt-8">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">表单与输入</h2>
      <p class="text-xs" style="color: var(--ui-muted-foreground)">
        标签、描述、错误都用 Field 串起来，读屏会一起念；焦点环来自 --ui-ring。
      </p>
    </header>

    <DemoCard name="Field / Label" note="标签、说明、错误共用一份校验状态" stack>
      <Field name="nickname" class="w-64">
        <FieldLabel>昵称</FieldLabel>
        <Input placeholder="例如：小满" />
        <FieldDescription>对外展示的名字，随时可以改。</FieldDescription>
        <FieldError />
      </Field>
      <div class="flex items-center gap-2">
        <Label for="preview-plan" class="text-xs">独立 Label 指向</Label>
        <Input id="preview-plan" class="h-8 w-32" value="Pro" />
      </div>
    </DemoCard>

    <DemoCard name="Input / Input Group" note="InputGroup 把按钮和输入框拼成一个控件" stack>
      <div class="flex flex-wrap items-center gap-3">
        <Input class="w-48" placeholder="普通输入框" aria-label="普通输入框" />
        <InputGroup class="w-56">
          <Input type="search" aria-label="搜索组件" placeholder="搜索组件…" />
          <InputClear aria-label="清空搜索" />
        </InputGroup>
        <Input class="w-48" aria-label="禁用输入框" placeholder="禁用" disabled />
      </div>
    </DemoCard>

    <DemoCard name="Textarea" note="多行输入，可以随内容长高" stack>
      <Textarea class="w-72" aria-label="留言" placeholder="说点什么…" />
    </DemoCard>

    <DemoCard name="Number Input" note="步进按钮按住会连发，也可以直接打字" stack>
      <NumberInput :default-value="2" :min="0" :max="20">
        <NumberInputGroup class="w-40">
          <!-- 皮肤会自动画 −/+ 图标（无 svg 时用 mask），所以这里不能再写文字 -->
          <NumberInputDecrement aria-label="减少" />
          <NumberInputControl aria-label="数量" />
          <NumberInputIncrement aria-label="增加" />
        </NumberInputGroup>
      </NumberInput>
    </DemoCard>

    <DemoCard name="Password Input" note="切换可见性，不打断表单提交" stack>
      <PasswordInput name="preview-password">
        <PasswordInputControl class="w-56" aria-label="密码" placeholder="输入密码" />
        <PasswordInputToggle aria-label="显示密码" />
      </PasswordInput>
    </DemoCard>

    <DemoCard name="Checkbox / Checkbox Group" note="单个用 CheckedState，成组用数组值" stack>
      <div class="flex flex-wrap items-center gap-5">
        <label class="flex items-center gap-2 text-xs">
          <Checkbox default-checked>
            <CheckboxIndicator aria-hidden="true" />
          </Checkbox>
          接收更新
        </label>
        <CheckboxGroup v-model:value="stacks" aria-label="技术栈" class="flex flex-wrap gap-4">
          <label v-for="item in ['vue', 'react', 'svelte']" :key="item" class="flex items-center gap-2 text-xs">
            <Checkbox :value="item">
              <CheckboxIndicator aria-hidden="true" />
            </Checkbox>
            {{ item }}
          </label>
        </CheckboxGroup>
        <output class="text-[11px]" style="color: var(--ui-muted-foreground)">已选 {{ stacks.join("、") || "无" }}</output>
      </div>
    </DemoCard>

    <DemoCard name="Radio / Radio Group" note="一组里只能选一个，方向键切换" stack>
      <Field>
        <FieldLabel>配送方式</FieldLabel>
        <RadioGroup default-value="standard" class="flex flex-wrap gap-4">
          <label class="flex items-center gap-2 text-xs">
            <Radio value="standard"><RadioIndicator /></Radio>
            标准
          </label>
          <label class="flex items-center gap-2 text-xs">
            <Radio value="express"><RadioIndicator /></Radio>
            加急
          </label>
          <label class="flex items-center gap-2 text-xs">
            <Radio value="pickup"><RadioIndicator /></Radio>
            自提
          </label>
        </RadioGroup>
      </Field>
    </DemoCard>

    <DemoCard name="Switch" note="立刻生效的开关；表单里可以用 Checkbox">
      <label class="flex items-center gap-2 text-xs">
        飞行模式
        <Switch><SwitchThumb /></Switch>
      </label>
      <label class="flex items-center gap-2 text-xs">
        自动保存
        <Switch default-checked><SwitchThumb /></Switch>
      </label>
    </DemoCard>

    <DemoCard name="Slider" note="拖动或方向键调整，自带隐藏 range 输入" stack>
      <div class="w-64">
        <Slider :default-value="40">
          <SliderValue class="text-[11px]" style="color: var(--ui-muted-foreground)" />
          <SliderControl>
            <SliderTrack>
              <SliderIndicator />
              <SliderThumb aria-label="音量" />
            </SliderTrack>
          </SliderControl>
        </Slider>
      </div>
    </DemoCard>

    <DemoCard
      name="Slider · 贴边拇指"
      note="thumb-alignment=&quot;edge&quot;（beta.24 新增）：取到 0 时拇指整个落在轨道内、边缘与轨道对齐；默认 center 会悬出去半颗"
      stack
    >
      <div class="flex w-64 flex-col gap-3">
        <div class="flex items-center gap-2">
          <span class="w-9 text-[11px]" style="color: var(--ui-muted-foreground)">center</span>
          <Slider :default-value="0" class="flex-1">
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb aria-label="居中拇指" />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-9 text-[11px]" style="color: var(--ui-muted-foreground)">edge</span>
          <Slider :default-value="0" thumb-alignment="edge" class="flex-1">
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb aria-label="贴边拇指" />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      </div>
    </DemoCard>

    <DemoCard name="Select" note="弹出层 portal 到 body，用的是同一批变量" stack>
      <Select placeholder="选择角色">
        <SelectTrigger class="w-56" aria-label="选择角色">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="viewer">只读</SelectItem>
          <SelectItem value="editor">编辑</SelectItem>
          <SelectItem value="admin">管理员</SelectItem>
        </SelectContent>
      </Select>
    </DemoCard>

    <DemoCard
      name="Select · 滚动箭头"
      note="列表高过弹层时上下出现箭头：指针停在上面就滚动，滚到头自动隐藏（beta.24 新增）"
      stack
    >
      <Select placeholder="选择城市">
        <SelectTrigger class="w-56" aria-label="选择城市">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectScrollUpArrow class="flex justify-center py-1" style="color: var(--ui-muted-foreground)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="m6 15 6-6 6 6" />
            </svg>
          </SelectScrollUpArrow>
          <SelectList class="max-h-44 overflow-y-auto">
            <SelectItem v-for="city in cities" :key="city" :value="city">{{ city }}</SelectItem>
          </SelectList>
          <SelectScrollDownArrow class="flex justify-center py-1" style="color: var(--ui-muted-foreground)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </SelectScrollDownArrow>
        </SelectContent>
      </Select>
    </DemoCard>

    <DemoCard name="Combobox" note="可搜索下拉，输入即过滤" stack>
      <div class="w-56">
        <Combobox>
          <ComboboxInput placeholder="搜索水果…" aria-label="水果" />
          <ComboboxContent>
            <ComboboxList>
              <ComboboxItem value="apple">苹果</ComboboxItem>
              <ComboboxItem value="banana">香蕉</ComboboxItem>
              <ComboboxItem value="cherry">樱桃</ComboboxItem>
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </DemoCard>

    <DemoCard name="Autocomplete" note="只做建议，不限制输入内容" stack>
      <div class="w-56">
        <Autocomplete>
          <AutocompleteLabel>城市</AutocompleteLabel>
          <AutocompleteInput placeholder="输入城市…" />
          <AutocompleteContent>
            <AutocompleteList>
              <AutocompleteItem value="shanghai">上海</AutocompleteItem>
              <AutocompleteItem value="shenzhen">深圳</AutocompleteItem>
              <AutocompleteItem value="chengdu">成都</AutocompleteItem>
            </AutocompleteList>
          </AutocompleteContent>
        </Autocomplete>
      </div>
    </DemoCard>

    <DemoCard name="Listbox" note="一直展开的选项列表" stack>
      <Listbox aria-label="配料" default-value="basil" class="w-48">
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
      </Listbox>
    </DemoCard>

    <DemoCard name="OTP Input" note="一个原生输入驱动多个格子，支持粘贴与自动填充" stack>
      <OTPInput :max-length="4" aria-label="验证码">
        <OTPInputGroup>
          <OTPInputSlot :index="0" />
          <OTPInputSlot :index="1" />
          <OTPInputSlot :index="2" />
          <OTPInputSlot :index="3" />
        </OTPInputGroup>
      </OTPInput>
    </DemoCard>

    <DemoCard name="Date Input / Time Input" note="按地区顺序分段输入，不弹日历" stack>
      <div class="flex flex-wrap items-end gap-4">
        <Field class="w-44">
          <FieldLabel>开始日期</FieldLabel>
          <DateInput default-value="2026-11-02" />
        </Field>
        <Field class="w-36">
          <FieldLabel>开会时间</FieldLabel>
          <TimeInput default-value="09:30" />
        </Field>
      </div>
    </DemoCard>

    <DemoCard name="Date Picker" note="输入框 + 触发按钮 + 日历弹层；弹层里能直接跳年月" stack>
      <div class="w-72">
        <DatePicker default-value="2026-10-16" month-format="short">
          <DatePickerInput aria-label="到期日" />
          <DatePickerTrigger aria-label="选择日期" />
          <DatePickerHint />
          <DatePickerContent>
            <!-- 三个 part 必须是 content 的直接子节点：皮肤用 grid-template-columns: auto 1fr auto 摆它们 -->
            <!-- 皮肤只在按钮里没有 svg 时才自己画箭头；留空子节点时库会塞一个 "‹" 字符，于是叠成两个箭头 -->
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
            <!-- 直接跳到年月：原生 select，min/max 决定年份范围；外层 div 在 content 网格里独占一行 -->
            <div class="flex items-center justify-center gap-1">
              <CalendarMonthSelect aria-label="月份" class="rounded-md px-1 text-xs" :style="selectSkin" />
              <CalendarYearSelect aria-label="年份" class="rounded-md px-1 text-xs" :style="selectSkin" />
            </div>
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
    </DemoCard>

    <DemoCard name="Calendar" note="方向键在日期间移动；头部两个原生 select 可直接跳年、跳月" stack>
      <div class="w-fit">
        <Calendar default-value="2026-10-16" month-format="short" min="1920-01-01" max="2030-12-31">
          <div class="mb-2 flex items-center gap-1">
            <CalendarPrevious aria-label="上个月">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </CalendarPrevious>
            <!-- 月份/年份由这两个 part 接管，可见标题就不需要了；留一个隐藏标题给读屏播报用 -->
            <CalendarHeading class="sr-only" />
            <CalendarMonthSelect aria-label="月份" class="rounded-md px-1 text-xs" :style="selectSkin" />
            <CalendarYearSelect aria-label="年份" class="rounded-md px-1 text-xs" :style="selectSkin" />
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
    </DemoCard>

    <DemoCard
      name="Calendar · 两位星期"
      note="weekday-format=&quot;two-letter&quot;（beta.24 新增）：Su / Mo / Tu 这种缩写。中文短名本来就是「周一」，两边一样，所以这里切到 en-US 才看得出差别"
      stack
    >
      <div class="w-fit">
        <Calendar
          locale="en-US"
          weekday-format="two-letter"
          month-format="short"
          default-value="2026-10-16"
        >
          <div class="mb-2 flex items-center gap-1">
            <CalendarPrevious aria-label="上个月">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </CalendarPrevious>
            <CalendarHeading class="sr-only" />
            <CalendarMonthSelect aria-label="月份" class="rounded-md px-1 text-xs" :style="selectSkin" />
            <CalendarYearSelect aria-label="年份" class="rounded-md px-1 text-xs" :style="selectSkin" />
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
    </DemoCard>

    <DemoCard name="Rating" note="半星、预览、键盘都能用；颜色来自 --ui-primary">
      <Rating aria-label="评分" :default-value="3" />
    </DemoCard>

    <DemoCard name="File Input" note="可点、可拖、可粘贴；列表按文件渲染" stack>
      <div class="w-80">
        <FileInput name="preview-files" multiple>
          <FileInputDropzone>
            <p class="text-xs" style="color: var(--ui-muted-foreground)">把文件拖到这里</p>
            <FileInputTrigger>选择文件</FileInputTrigger>
          </FileInputDropzone>
          <FileInputList aria-label="已选文件">
            <FileInputItem v-slot="{ state }">
              <span class="truncate text-xs">{{ state.file.name }}</span>
              <span class="text-[10px]" style="color: var(--ui-muted-foreground)">{{ formatFileSize(state.file.size) }}</span>
              <FileInputItemRemove aria-label="移除文件">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </FileInputItemRemove>
            </FileInputItem>
          </FileInputList>
        </FileInput>
      </div>
    </DemoCard>

    <DemoCard name="Color Picker" note="区域 + 色相滑块 + 十六进制输入" stack>
      <div class="w-56">
        <ColorPicker aria-label="品牌色" default-value="#0ea5e9">
          <ColorPickerArea>
            <ColorPickerAreaThumb />
          </ColorPickerArea>
          <ColorPickerSlider channel="hue">
            <ColorPickerSliderThumb />
          </ColorPickerSlider>
          <div class="flex items-center gap-2">
            <ColorPickerSwatch aria-label="当前颜色" />
            <ColorPickerInput aria-label="十六进制" class="flex-1" />
          </div>
        </ColorPicker>
      </div>
    </DemoCard>

    <DemoCard name="Token Input" note="文字与 token 混排，token 有自己的删除按钮" stack>
      <div class="w-full max-w-md">
        <TokenInput :default-value="draft">
          <TokenInputEditor aria-label="提示词" />
        </TokenInput>
      </div>
    </DemoCard>

    <DemoCard name="Trigger Menu" note="输入 @ 或 / 时在光标处弹建议" stack>
      <div class="w-72">
        <TriggerMenu :triggers="[{ char: '@' }]">
          <TriggerMenuInput aria-label="消息" placeholder="输入 @ 提某个人…" />
          <TriggerMenuContent>
            <TriggerMenuList>
              <TriggerMenuItem value="hollis" label="Hollis Grant">Hollis Grant</TriggerMenuItem>
              <TriggerMenuItem value="ines" label="Inès Moreau">Inès Moreau</TriggerMenuItem>
            </TriggerMenuList>
          </TriggerMenuContent>
        </TriggerMenu>
      </div>
    </DemoCard>
  </section>
</template>
