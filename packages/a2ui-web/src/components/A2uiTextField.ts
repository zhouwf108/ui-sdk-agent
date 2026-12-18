import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import type {
  UiFieldElement,
  UiInputElement,
  UiNumberInputElement,
  UiPasswordInputElement,
  UiTextareaElement,
} from "@ui-sdk/web/events"
import { applyAttrs, applyInvalidStyle, applyStyle, mergeStyle, setErrorMessage, setHidden, uiElement } from "../dom"
import { asText, cancelable, eventValue, invalidOf, writeBack } from "../inputs"
import type { A2uiComponentContext, A2uiComponentRenderer } from "../types"

const VARIANTS = ["shortText", "longText", "number", "obscured"] as const
type Variant = (typeof VARIANTS)[number]

interface ControlState {
  text: string
  placeholder: string
  ariaAttrs: Record<string, string>
}

/**
 * `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput`。
 *
 * 四种形态共用一个 `<ui-field>`：变体变化时只换里面的控件，
 * 标签、错误提示与校验状态都留在原位，宿主不该看到整块重建。
 */
export const A2uiTextField: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiFieldElement>("ui-field")
  const label = uiElement("ui-field-label")
  const error = uiElement("ui-field-error")
  // 错误槽常驻：只切文案，提示出现/消失时字段高度不变。
  mergeStyle(error, errorSlotStyle())
  root.append(label, error)

  let variant: Variant | null = null
  let control: HTMLElement | null = null

  const apply = (view: A2uiComponentContext): void => {
    const next = enumProp(view.values, "variant", VARIANTS, "shortText")
    const text = asText(view.values.value)
    const labelText = stringProp(view.values, "label")
    const placeholder = stringProp(view.values, "placeholder")
    const message = view.errors[0] ?? ""

    applyAttrs(root, { ...view.dataAttrs, "data-a2ui-variant": next })
    root.invalid = invalidOf(view.valid)
    applyStyle(root, view.weightStyle)

    label.textContent = labelText
    setHidden(label, !labelText)

    if (control && variant !== next) {
      control.remove()
      control = null
    }
    if (!control) {
      variant = next
      control = createControl(next, ctx)
      root.insertBefore(control, error)
    }
    updateControl(control, next, { text, placeholder, ariaAttrs: view.ariaAttrs })

    // 数字框与密码框的 invalid 样式底座没写全：数字框补在真正带边框的 <input> 上，
    // 密码框补在 `ui-password-input` 盒子上（它就是底座画边框的那一层）。
    const bordered =
      next === "number" ? control.querySelector("input") : next === "obscured" ? control : null
    applyInvalidStyle(bordered, invalidOf(view.valid))

    setErrorMessage(error, message)
  }

  ctx.watch(apply)
  return root
}

/** 控件的写回：`value` 在协议里是字符串，`number` 形态也只做边界转换。 */
function createControl(variant: Variant, ctx: A2uiComponentContext): HTMLElement {
  const onValue = (event: Event): void => {
    const write = writeBack(
      (key, value) => ctx.set(key, value),
      "value",
      variant === "number" ? (value) => (value == null ? "" : String(value)) : asText,
    )
    write(eventValue(event), cancelable(event))
  }

  if (variant === "longText") {
    const element = uiElement<UiTextareaElement>("ui-textarea")
    element.append(document.createElement("textarea"))
    element.addEventListener("valuechange", onValue)
    return element
  }

  if (variant === "number") {
    const element = uiElement<UiNumberInputElement>("ui-number-input")
    const group = uiElement("ui-number-input-group")
    const control = uiElement("ui-number-input-control")
    const input = document.createElement("input")
    input.type = "text"
    input.inputMode = "decimal"
    control.append(input)
    group.append(control)
    element.append(group)
    element.addEventListener("valuechange", onValue)
    return element
  }

  if (variant === "obscured") {
    const element = uiElement<UiPasswordInputElement>("ui-password-input")
    const input = document.createElement("input")
    input.type = "password"
    input.autocomplete = "off"
    // 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。
    input.setAttribute("data-agent-secret", "")
    element.append(input)
    element.addEventListener("valuechange", onValue)
    return element
  }

  const element = uiElement<UiInputElement>("ui-input")
  element.append(document.createElement("input"))
  element.addEventListener("valuechange", onValue)
  return element
}

function updateControl(control: HTMLElement, variant: Variant, state: ControlState): void {
  const native = control.querySelector("input, textarea") as HTMLInputElement | HTMLTextAreaElement | null
  if (native) {
    native.placeholder = state.placeholder
    // aria 落在真正的控件上，而不是 display:contents 的包装元素。
    applyAttrs(native, state.ariaAttrs)
  }

  if (variant === "longText") {
    ;(control as UiTextareaElement).value = state.text
    return
  }
  if (variant === "number") {
    // 协议里 `value` 仍是字符串；dataModel 保持字符串，只在这里转成控件的 number。
    const raw = state.text.trim()
    const parsed = raw ? Number(raw) : Number.NaN
    ;(control as UiNumberInputElement).value = Number.isFinite(parsed) ? parsed : null
    return
  }
  if (variant === "obscured") {
    ;(control as UiPasswordInputElement).value = state.text
    return
  }
  ;(control as UiInputElement).value = state.text
}
