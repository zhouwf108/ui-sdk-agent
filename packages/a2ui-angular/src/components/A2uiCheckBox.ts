import { Component, computed, input, type InputSignal } from "@angular/core"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/angular/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/angular/field"
import { stringProp } from "@ui-sdk-a2ui/core"
import type { ComponentNode } from "@ui-sdk-a2ui/core"
import { A2uiAttrs } from "../attrs"
import { asBoolean, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { weightStyle } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import { useA2uiNode } from "../reactive"

/** `Field` + `Checkbox`；`value` 是 `DynamicBoolean`，写回布尔而不是字符串。 */
@Component({
  selector: "a2ui-check-box",
  imports: [A2uiAttrs, Checkbox, CheckboxIndicator, Field, FieldError, FieldLabel],
  template: `
    <div uiField [a2uiAttrs]="view.dataAttrs()" [invalid]="invalid()" [style]="style()">
      <!-- FieldLabel 放在控件之后：点标签切换勾选，这是 ui-sdk 的 Field 内约定的顺序。 -->
      <div uiCheckbox [a2uiAttrs]="view.ariaAttrs()" [checked]="checked()" (beforeCheckedChange)="writeChecked($event.value, $event)">
        <span uiCheckboxIndicator></span>
      </div>
      @if (label()) {
        <label uiFieldLabel>{{ label() }}</label>
      }
      <div [style]="errorSlot">
        @if (view.errors().length > 0) {
          <div uiFieldError>{{ view.errors()[0] }}</div>
        }
      </div>
    </div>
  `,
})
export class A2uiCheckBox {
  readonly node: InputSignal<ComponentNode> = input.required<ComponentNode>()

  protected readonly view = useA2uiNode(this.node)

  protected readonly label = computed(() => stringProp(this.view.values(), "label"))
  protected readonly checked = computed(() => asBoolean(this.view.values().value))
  protected readonly invalid = computed(() => invalidOf(this.view.valid()))
  protected readonly style = computed(() => weightStyle(this.view.weight()))

  /** 常驻的错误槽：提示出现/消失时字段高度不变，同一行里的邻居不会被挤动。 */
  protected readonly errorSlot = errorSlotStyle()

  protected readonly writeChecked = writeBack(this.view.set, "value", (next) => next === true)
}
