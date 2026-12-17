import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import type {
  UiCheckboxGroupElement,
  UiFieldElement,
  UiInputElement,
  UiRadioGroupElement,
} from "@ui-sdk/web/events"
import { applyAttrs, applyStyle, mergeStyle, setErrorMessage, setHidden, uiElement } from "../dom"
import { asBoolean, asStringList, asText, cancelable, eventValue, invalidOf, writeBack } from "../inputs"
import type { A2uiComponentContext, A2uiComponentRenderer } from "../types"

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

type ChoiceGroup = UiCheckboxGroupElement | UiRadioGroupElement

/**
 * 单选走 `RadioGroup`，多选走 `CheckboxGroup`；`value` 是 `DynamicStringList`。
 *
 * 过滤框是视图状态，不进 dataModel —— agent 改 dataModel 时不该被临时输入影响。
 */
export const A2uiChoicePicker: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiFieldElement>("ui-field")
  const label = uiElement("ui-field-label")
  const filter = uiElement<UiInputElement>("ui-input")
  const filterInput = document.createElement("input")
  filterInput.type = "search"
  filter.append(filterInput)
  const empty = uiElement("span", { "data-a2ui-empty": "" })
  const error = uiElement("ui-field-error")
  // 错误槽常驻：只切文案，提示出现/消失时字段高度不变。
  mergeStyle(error, errorSlotStyle())
  root.append(label, filter, empty, error)

  let filterText = ""
  let kind: "radio" | "checkbox" | null = null
  let group: ChoiceGroup | null = null
  let optionsSignature = ""

  filter.addEventListener("valuechange", (event) => {
    filterText = asText(eventValue(event))
    apply(ctx)
  })

  function ensureGroup(multiple: boolean): ChoiceGroup {
    const next = multiple ? "checkbox" : "radio"
    if (kind === next && group) return group

    const write = writeBack(
      (key, value) => ctx.set(key, value),
      "value",
      multiple ? (value) => asStringList(value) : (value) => (typeof value === "string" ? [value] : []),
    )
    const onValue = (event: Event): void => {
      write(eventValue(event), cancelable(event))
    }

    group?.remove()
    group = multiple
      ? uiElement<UiCheckboxGroupElement>("ui-checkbox-group")
      : uiElement<UiRadioGroupElement>("ui-radio-group")
    group.addEventListener("valuechange", onValue)
    kind = next
    optionsSignature = ""
    root.insertBefore(group, empty)
    return group
  }

  const apply = (view: A2uiComponentContext): void => {
    const variant = enumProp(view.values, "variant", VARIANTS, "mutuallyExclusive")
    const displayStyle = enumProp(view.values, "displayStyle", DISPLAY_STYLES, "checkbox")
    const labelText = stringProp(view.values, "label")
    const multiple = variant === "multipleSelection"
    const filterable = asBoolean(view.values.filterable)
    const message = view.errors[0] ?? ""

    applyAttrs(root, {
      ...view.dataAttrs,
      "data-a2ui-variant": variant,
      "data-a2ui-display-style": displayStyle,
    })
    root.invalid = invalidOf(view.valid)
    applyStyle(root, view.weightStyle)

    label.textContent = labelText
    setHidden(label, !labelText)

    setHidden(filter, !filterable)
    filterInput.placeholder = labelText ? `Filter ${labelText}` : "Filter options"

    const control = ensureGroup(multiple)
    const options = optionsOf(view.values.options)
    const needle = filterText.trim().toLowerCase()
    const visible = needle
      ? options.filter((option) => option.label.toLowerCase().includes(needle))
      : options

    const signature = `${multiple ? "m" : "s"}\u0000${needle}\u0000${visible
      .map((option) => `${option.value}\u0000${option.label}`)
      .join("\u0001")}`
    if (signature !== optionsSignature) {
      optionsSignature = signature
      control.replaceChildren(...visible.map((option) => choiceOf(option, multiple)))
    }

    // aria 落在真正的控件组上（radio / checkbox group 各有一个 role）。
    applyAttrs(control, view.ariaAttrs)

    const selected = asStringList(view.values.value)
    if (multiple) {
      const checkboxGroup = control as UiCheckboxGroupElement
      // 还没连接 / 还没初始化时 `value` 是 `undefined`，不能直接 `.join()`。
      const current = asStringList(checkboxGroup.value)
      if (current.join("\u0001") !== selected.join("\u0001")) checkboxGroup.value = selected
    } else {
      const radioGroup = control as UiRadioGroupElement
      const single = selected[0] ?? null
      if (radioGroup.value !== single) radioGroup.value = single
    }

    setHidden(empty, visible.length > 0)
    setErrorMessage(error, message)
  }

  ctx.watch(apply)
  return root
}

function choiceOf(option: Choice, multiple: boolean): HTMLElement {
  const wrapper = document.createElement("label")
  const control = uiElement(multiple ? "ui-checkbox" : "ui-radio", { value: option.value })
  control.append(uiElement(multiple ? "ui-checkbox-indicator" : "ui-radio-indicator"))
  const text = document.createElement("span")
  text.textContent = option.label
  wrapper.append(control, text)
  return wrapper
}
