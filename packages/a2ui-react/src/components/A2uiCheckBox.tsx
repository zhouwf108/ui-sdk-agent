import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/** `Field` + `Checkbox`；`value` 是 `DynamicBoolean`，写回布尔而不是字符串。 */
export function A2uiCheckBox({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle, set, invalid, message } = useA2uiNode(node)

  const label = stringProp(values, "label")
  const checked = asBoolean(values.value)
  const onChecked = writeBack(set, "value", (next) => next === true)

  return (
    <Field {...(dataAttrs as Record<string, string>)} invalid={invalid} style={weightStyle}>
      {/* FieldLabel 放在控件之后：点标签切换勾选，这是 ui-sdk 在 Field 内约定的顺序。 */}
      <Checkbox {...(ariaAttrs as Record<string, string>)} checked={checked} onCheckedChange={onChecked}>
        <CheckboxIndicator />
      </Checkbox>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <div style={errorSlotStyle()}>
        {message ? <FieldError>{message}</FieldError> : null}
      </div>
    </Field>
  )
}
