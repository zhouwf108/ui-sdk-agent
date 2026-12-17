import { stringProp } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import type { UiCheckboxElement, UiFieldElement } from "@ui-sdk/web/events"
import { applyAttrs, applyStyle, mergeStyle, setErrorMessage, setHidden, uiElement } from "../dom"
import { asBoolean, cancelable, eventValue, invalidOf, writeBack } from "../inputs"
import type { A2uiComponentRenderer } from "../types"

/** `Field` + `Checkbox`；`value` 是 `DynamicBoolean`，写回布尔而不是字符串。 */
export const A2uiCheckBox: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiFieldElement>("ui-field")
  const checkbox = uiElement<UiCheckboxElement>("ui-checkbox")
  const indicator = uiElement("ui-checkbox-indicator")
  const label = uiElement("ui-field-label")
  const error = uiElement("ui-field-error")
  // 错误槽常驻：只切文案，提示出现/消失时字段高度不变。
  mergeStyle(error, errorSlotStyle())
  checkbox.append(indicator)
  // FieldLabel 放在控件之后：点标签切换勾选，这是 ui-sdk 在 Field 内约定的顺序。
  root.append(checkbox, label, error)

  const write = writeBack((key, value) => ctx.set(key, value), "value", (next) => next === true)

  checkbox.addEventListener("checkedchange", (event) => {
    const next = eventValue(event) === true
    if (next === asBoolean(ctx.values.value)) return
    write(next, cancelable(event))
  })

  ctx.watch((view) => {
    const labelText = stringProp(view.values, "label")
    const message = view.errors[0] ?? ""

    applyAttrs(root, view.dataAttrs)
    root.invalid = invalidOf(view.valid)
    applyStyle(root, view.weightStyle)

    // aria 落在真正的控件上：`<ui-checkbox>` 自带 `role="checkbox"`。
    applyAttrs(checkbox, view.ariaAttrs)
    const checked = asBoolean(view.values.value)
    if (checkbox.checked !== checked) checkbox.checked = checked

    label.textContent = labelText
    setHidden(label, !labelText)
    setErrorMessage(error, message)
  })

  return root
}
