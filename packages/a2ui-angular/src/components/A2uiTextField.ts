import { Component, computed, input, type InputSignal } from "@angular/core"
import { Field, FieldError, FieldLabel } from "@ui-sdk/angular/field"
import { Input } from "@ui-sdk/angular/input"
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/angular/number-input"
import { PasswordInput, PasswordInputControl } from "@ui-sdk/angular/password-input"
import { Textarea } from "@ui-sdk/angular/textarea"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { asText, invalidFieldStyle, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

const VARIANTS = ["shortText", "longText", "number", "obscured"] as const

/** `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput`。 */
@Component({
  selector: "a2ui-text-field",
  imports: [
    A2uiAttrs,
    Field,
    FieldError,
    FieldLabel,
    Input,
    NumberInput,
    NumberInputControl,
    NumberInputGroup,
    PasswordInput,
    PasswordInputControl,
    Textarea,
  ],
  template: `
    <div
      uiField
      [a2uiAttrs]="view.dataAttrs()"
      [attr.data-a2ui-variant]="variant()"
      [invalid]="invalid()"
      [style]="style()"
    >
      @if (label()) {
        <label uiFieldLabel>{{ label() }}</label>
      }

      @switch (variant()) {
        @case ("longText") {
          <textarea
            uiTextarea
            [a2uiAttrs]="view.ariaAttrs()"
            [value]="text()"
            [placeholder]="placeholder()"
            (beforeValueChange)="writeText($event.value, $event)"
          ></textarea>
        }
        @case ("number") {
          <div uiNumberInput [value]="numeric()" (beforeValueChange)="writeNumber($event.value, $event)">
            <div uiNumberInputGroup [a2uiAttrs]="view.ariaAttrs()">
              <input uiNumberInputControl [placeholder]="placeholder()" [style]="invalidStyle()" />
            </div>
          </div>
        }
        @case ("obscured") {
          <div
            uiPasswordInput
            autoComplete="off"
            [value]="text()"
            [style]="invalidStyle()"
            (beforeValueChange)="writeText($event.value, $event)"
          >
            <!-- 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。 -->
            <input
              uiPasswordInputControl
              data-agent-secret
              [a2uiAttrs]="view.ariaAttrs()"
              [placeholder]="placeholder()"
            />
          </div>
        }
        @default {
          <input
            uiInput
            [a2uiAttrs]="view.ariaAttrs()"
            [value]="text()"
            [placeholder]="placeholder()"
            (beforeValueChange)="writeText($event.value, $event)"
          />
        }
      }

      <div [style]="errorSlot">
        @if (view.errors().length > 0) {
          <div uiFieldError>{{ view.errors()[0] }}</div>
        }
      </div>
    </div>
  `,
})
export class A2uiTextField {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly variant = computed(() => enumProp(this.view.values(), "variant", VARIANTS, "shortText"))
  protected readonly label = computed(() => stringProp(this.view.values(), "label"))
  protected readonly placeholder = computed(() => stringProp(this.view.values(), "placeholder"))
  protected readonly text = computed(() => asText(this.view.values().value))
  protected readonly invalid = computed(() => invalidOf(this.view.valid()))

  /** `@checks` 失败时要补到部件上的红边 / 淡红环（数字框与密码框底座没给全）。 */
  protected readonly invalidStyle = computed(() => invalidFieldStyle(this.invalid()))

  /** `variant: "number"` 时 `value` 在协议里仍是字符串；这里只做边界转换，dataModel 保持字符串。 */
  protected readonly numeric = computed(() => {
    const raw = this.text().trim()
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  })

  protected readonly style = computed(() => weightStyle(this.view.weight()))

  /** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
  protected readonly errorSlot = errorSlotStyle()

  protected readonly writeText = writeBack(this.view.set, "value", asText)
  protected readonly writeNumber = writeBack(this.view.set, "value", (next) => (next == null ? "" : String(next)))
}
