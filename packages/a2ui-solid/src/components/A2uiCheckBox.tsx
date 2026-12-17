import { Show } from "solid-js"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** `Field` + `Checkbox`；`value` 是 `DynamicBoolean`，写回布尔而不是字符串。 */
export function A2uiCheckBox(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const label = () => stringProp(view.values(), "label")
  const checked = () => asBoolean(view.values().value)
  const onChecked = writeBack(view.set, "value", (next) => next === true)

  return (
    <Field {...view.dataAttrs()} invalid={invalidOf(view.valid())} style={view.weightStyle()}>
      {/* FieldLabel 放在控件之后：点标签切换勾选，这是 ui-sdk 在 Field 内约定的顺序。 */}
      <Checkbox {...view.ariaAttrs()} checked={checked()} onCheckedChange={onChecked}>
        <CheckboxIndicator />
      </Checkbox>
      <Show when={label()}>{(name) => <FieldLabel>{name()}</FieldLabel>}</Show>
      <div style={errorSlotStyle()}>
        <Show when={view.errors().length > 0}>
          <FieldError>{view.errors()[0]}</FieldError>
        </Show>
      </div>
    </Field>
  )
}
