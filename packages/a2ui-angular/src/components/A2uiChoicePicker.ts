import { Component, computed, input, signal, type InputSignal } from "@angular/core"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/angular/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/angular/field"
import { Input } from "@ui-sdk/angular/input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/angular/radio"
import { Toggle, ToggleGroup } from "@ui-sdk/angular/toggle"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { asBoolean, asStringList, asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { chipStyle, chipsGroupStyle, errorSlotStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const VARIANTS = ["mutuallyExclusive", "multipleSelection"] as const
const DISPLAY_STYLES = ["checkbox", "chips"] as const

interface Choice {
  value: string
  label: string
}

/** `options[].label` 本身也可能是绑定（`unwrapValue` 已解过），这里只做形态收敛。 */
function optionsOf(raw: unknown): Choice[] {
  if (!Array.isArray(raw)) return []
  const out: Choice[] = []
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const value = typeof record.value === "string" ? record.value : ""
    if (!value) continue
    out.push({ value, label: asText(record.label) || value })
  }
  return out
}

/** 单选走 `RadioGroup`，多选走 `CheckboxGroup`；`value` 是 `DynamicStringList`。 */
@Component({
  selector: "a2ui-choice-picker",
  imports: [
    A2uiAttrs,
    Checkbox,
    CheckboxGroup,
    CheckboxIndicator,
    Field,
    FieldError,
    FieldLabel,
    Input,
    Radio,
    RadioGroup,
    RadioIndicator,
    Toggle,
    ToggleGroup,
  ],
  template: `
    <div
      uiField
      [a2uiAttrs]="view.dataAttrs()"
      [attr.data-a2ui-variant]="variant()"
      [attr.data-a2ui-display-style]="displayStyle()"
      [invalid]="invalid()"
      [style]="style()"
    >
      @if (label()) {
        <label uiFieldLabel>{{ label() }}</label>
      }

      @if (filterable()) {
        <input
          uiInput
          type="search"
          [value]="filter()"
          [placeholder]="label() ? 'Filter ' + label() : 'Filter options'"
          (beforeValueChange)="filter.set(asText($event.value))"
        />
      }

      @if (displayStyle() === 'chips') {
        <!-- chips 的语义就是 role="group" + button[aria-pressed]，正好是底座的 ToggleGroup。 -->
        <div
          uiToggleGroup
          [a2uiAttrs]="view.ariaAttrs()"
          [value]="selected()"
          [multiple]="multiple()"
          [style]="chipsGroup"
          (beforeValueChange)="writeChips($event.value, $event)"
        >
          @for (option of visibleOptions(); track option.value) {
            <button uiToggle [value]="option.value" [style]="chip">{{ option.label }}</button>
          }
        </div>
      } @else if (multiple()) {
        <div uiCheckboxGroup [a2uiAttrs]="view.ariaAttrs()" [value]="selected()" (beforeValueChange)="writeMultiple($event.value, $event)">
          @for (option of visibleOptions(); track option.value) {
            <label>
              <div uiCheckbox [value]="option.value"><span uiCheckboxIndicator></span></div>
              <span>{{ option.label }}</span>
            </label>
          }
        </div>
      } @else {
        <div uiRadioGroup [a2uiAttrs]="view.ariaAttrs()" [value]="single()" (beforeValueChange)="writeSingle($event.value, $event)">
          @for (option of visibleOptions(); track option.value) {
            <label>
              <span uiRadio [value]="option.value"><span uiRadioIndicator></span></span>
              <span>{{ option.label }}</span>
            </label>
          }
        </div>
      }

      @if (visibleOptions().length === 0) {
        <span data-a2ui-empty hidden></span>
      }
      <div [style]="errorSlot">
        @if (view.errors().length > 0) {
          <div uiFieldError>{{ view.errors()[0] }}</div>
        }
      </div>
    </div>
  `,
})
export class A2uiChoicePicker {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly variant = computed(() => enumProp(this.view.values(), "variant", VARIANTS, "mutuallyExclusive"))
  protected readonly displayStyle = computed(() =>
    enumProp(this.view.values(), "displayStyle", DISPLAY_STYLES, "checkbox"),
  )
  protected readonly label = computed(() => stringProp(this.view.values(), "label"))
  protected readonly multiple = computed(() => this.variant() === "multipleSelection")
  protected readonly filterable = computed(() => asBoolean(this.view.values().filterable))
  protected readonly invalid = computed(() => invalidOf(this.view.valid()))
  protected readonly style = computed(() => weightStyle(this.view.weight()))

  /** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
  protected readonly errorSlot = errorSlotStyle()

  /** chips 只补换行与间距；底色、选中态、键盘漫游全归部件的 Toggle。 */
  protected readonly chipsGroup = chipsGroupStyle()
  protected readonly chip = chipStyle()

  protected readonly options = computed(() => optionsOf(this.view.values().options))
  protected readonly selected = computed(() => asStringList(this.view.values().value))
  protected readonly single = computed(() => this.selected()[0] ?? null)

  /** 过滤框是视图状态，不进 dataModel —— agent 读 dataModel 时不该被临时输入影响。 */
  protected readonly filter = signal("")

  protected readonly visibleOptions = computed(() => {
    const needle = this.filter().trim().toLowerCase()
    if (!needle) return this.options()
    return this.options().filter((option) => option.label.toLowerCase().includes(needle))
  })

  protected readonly asText = asText

  protected readonly writeMultiple = writeBack(this.view.set, "value", (next) => asStringList(next))
  protected readonly writeSingle = writeBack(this.view.set, "value", (next) => (typeof next === "string" ? [next] : []))
  /** chips 与 checkbox 组回写的都是 `DynamicStringList`，单选/多选由部件的 `multiple` 决定。 */
  protected readonly writeChips = writeBack(this.view.set, "value", (next) => asStringList(next))
}
