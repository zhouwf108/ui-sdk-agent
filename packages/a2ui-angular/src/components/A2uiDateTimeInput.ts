import { Component, computed, input, type InputSignal } from "@angular/core"
import { DateInput } from "@ui-sdk/angular/date-input"
import { Field, FieldError, FieldLabel } from "@ui-sdk/angular/field"
import { TimeInput } from "@ui-sdk/angular/time-input"
import { stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { asBoolean, asText, invalidFieldStyle, invalidOf, isoBound, writeBack } from "@ui-sdk-a2ui/core"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

/**
 * 三种形态都落到同一个 ISO 8601 值上：
 * - 只有时间 → `TimeInput`
 * - 日期（含「日期 + 时间」）→ `DateInput`，`granularity: "minute"` 就是带时间的输入
 *
 * 没有走日期弹层：`DateInput` 的键盘分段输入在受控场景下更稳，也不需要额外的打开/关闭状态。
 */
@Component({
  selector: "a2ui-date-time-input",
  imports: [A2uiAttrs, DateInput, Field, FieldError, FieldLabel, TimeInput],
  template: `
    <div uiField [a2uiAttrs]="view.dataAttrs()" [attr.data-a2ui-mode]="mode()" [invalid]="invalid()" [style]="style()">
      @if (label()) {
        <label uiFieldLabel>{{ label() }}</label>
      }

      @if (mode() === "time") {
        <div
          uiTimeInput
          granularity="minute"
          [a2uiAttrs]="view.ariaAttrs()"
          [value]="current() || null"
          [min]="bound().min"
          [max]="bound().max"
          [style]="invalidStyle()"
          (beforeValueChange)="writeValue($event.value, $event)"
        ></div>
      } @else {
        <div
          uiDateInput
          [granularity]="mode() === 'datetime' ? 'minute' : 'day'"
          [a2uiAttrs]="view.ariaAttrs()"
          [value]="current() || null"
          [min]="bound().min"
          [max]="bound().max"
          [style]="invalidStyle()"
          (beforeValueChange)="writeValue($event.value, $event)"
        ></div>
      }

      <div [style]="errorSlot">
        @if (view.errors().length > 0) {
          <div uiFieldError>{{ view.errors()[0] }}</div>
        }
      </div>
    </div>
  `,
})
export class A2uiDateTimeInput {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly label = computed(() => stringProp(this.view.values(), "label"))
  protected readonly mode = computed<"date" | "time" | "datetime">(() => {
    const withDate = asBoolean(this.view.values().enableDate)
    const withTime = asBoolean(this.view.values().enableTime)
    if (withDate && withTime) return "datetime"
    return withTime ? "time" : "date"
  })

  protected readonly current = computed(() => asText(this.view.values().value))
  protected readonly bound = computed(() => {
    const mode = this.mode() === "time" ? "time" : "date"
    return {
      min: isoBound(this.view.values().min, mode),
      max: isoBound(this.view.values().max, mode),
    }
  })

  protected readonly invalid = computed(() => invalidOf(this.view.valid()))

  /** `@checks` 失败时要补到部件上的红边 / 淡红环（日期 / 时间控件的聚焦环会盖掉红边）。 */
  protected readonly invalidStyle = computed(() => invalidFieldStyle(this.invalid()))
  protected readonly style = computed(() => weightStyle(this.view.weight()))

  /** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
  protected readonly errorSlot = errorSlotStyle()

  /** 协议里没设时是空串；部件用 `null` 表示"还没有值"。 */
  protected readonly writeValue = writeBack(this.view.set, "value", (next) => (next == null ? "" : String(next)))
}
