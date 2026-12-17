import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { chipStyle, chipsGroupStyle, errorSlotStyle } from "@ui-sdk-a2ui/core"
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

/**
 * `ui-toggle-group` 的状态是 `value: string[]`，与 checkbox group 同形；
 * 这里只补 web 适配层还没导出的那两个成员的类型。
 */
interface ToggleGroupElement extends HTMLElement {
  value?: string[] | null
  multiple?: boolean
}

type GroupKind = "radio" | "checkbox" | "chips"
type ChoiceGroup = UiCheckboxGroupElement | UiRadioGroupElement | ToggleGroupElement

const GROUP_TAG: Record<GroupKind, string> = {
  radio: "ui-radio-group",
  checkbox: "ui-checkbox-group",
  chips: "ui-toggle-group",
}

/**
 * 单选走 `RadioGroup`，多选走 `CheckboxGroup`，`displayStyle: "chips"` 走 `ToggleGroup`。
 *
 * chips 的语义就是官方参考实现的 `role="group"` + `button[aria-pressed]`，正好是
 * 底座的 `ui-toggle-group`；这里只补它没有的换行与块间距，外观仍归部件。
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
  let kind: GroupKind | null = null
  let group: ChoiceGroup | null = null
  let optionsSignature = ""

  filter.addEventListener("valuechange", (event) => {
    filterText = asText(eventValue(event))
    apply(ctx)
  })

  function ensureGroup(next: GroupKind): ChoiceGroup {
    if (kind === next && group) return group

    const single = next === "radio"
    const write = writeBack(
      (key, value) => ctx.set(key, value),
      "value",
      single ? (value) => (typeof value === "string" ? [value] : []) : (value) => asStringList(value),
    )
    const onValue = (event: Event): void => {
      write(eventValue(event), cancelable(event))
    }

    group?.remove()
    group = uiElement<ChoiceGroup>(GROUP_TAG[next])
    if (next === "chips") mergeStyle(group, chipsGroupStyle())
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
    const next: GroupKind = displayStyle === "chips" ? "chips" : multiple ? "checkbox" : "radio"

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

    const control = ensureGroup(next)
    const options = optionsOf(view.values.options)
    const needle = filterText.trim().toLowerCase()
    const visible = needle
      ? options.filter((option) => option.label.toLowerCase().includes(needle))
      : options

    const signature = `${next}\u0000${needle}\u0000${visible
      .map((option) => `${option.value}\u0000${option.label}`)
      .join("\u0001")}`
    if (signature !== optionsSignature) {
      optionsSignature = signature
      control.replaceChildren(...visible.map((option) => choiceOf(option, next)))
    }

    // aria 落在真正的控件组上（radio / checkbox / toggle group 各有一个 role）。
    applyAttrs(control, view.ariaAttrs)

    const selected = asStringList(view.values.value)
    if (next === "radio") {
      const radioGroup = control as UiRadioGroupElement
      const one = selected[0] ?? null
      if (radioGroup.value !== one) radioGroup.value = one
    } else if (next === "chips") {
      const chips = control as ToggleGroupElement
      // chips 的单选/多选由部件的 `multiple` 决定，渲染器只负责把值送进去。
      if (chips.multiple !== multiple) chips.multiple = multiple
      // 还没连接 / 还没初始化时 `value` 是 `undefined`，不能直接 `.join()`。
      const current = asStringList(chips.value)
      if (current.join("\u0001") !== selected.join("\u0001")) chips.value = selected
    } else {
      const checkboxGroup = control as UiCheckboxGroupElement
      const current = asStringList(checkboxGroup.value)
      if (current.join("\u0001") !== selected.join("\u0001")) checkboxGroup.value = selected
    }

    setHidden(empty, visible.length > 0)
    setErrorMessage(error, message)
  }

  ctx.watch(apply)
  return root
}

function choiceOf(option: Choice, kind: GroupKind): HTMLElement {
  if (kind === "chips") {
    const host = uiElement("ui-toggle", { value: option.value })
    /**
     * `ui-toggle` 是 `display: contents` 包装：样式与文案都要落在它自己创建的
     * `<button>` 上。这里直接给出 `<button>`，既省一次搬迁，也让 chip 样式有落点。
     */
    const button = document.createElement("button")
    button.type = "button"
    button.textContent = option.label
    applyStyle(button, chipStyle())
    host.append(button)
    return host
  }

  const multiple = kind === "checkbox"
  const wrapper = document.createElement("label")
  const control = uiElement(multiple ? "ui-checkbox" : "ui-radio", { value: option.value })
  control.append(uiElement(multiple ? "ui-checkbox-indicator" : "ui-radio-indicator"))
  const text = document.createElement("span")
  text.textContent = option.label
  wrapper.append(control, text)
  return wrapper
}
