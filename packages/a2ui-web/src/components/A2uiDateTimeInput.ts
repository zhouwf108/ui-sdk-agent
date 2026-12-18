import { stringProp } from "@ui-sdk-a2ui/core"
import { errorSlotStyle } from "@ui-sdk-a2ui/core"
import type { UiDateInputElement, UiFieldElement, UiTimeInputElement } from "@ui-sdk/web/events"
import { applyAttrs, applyInvalidStyle, applyStyle, mergeStyle, setErrorMessage, setHidden, uiElement } from "../dom"
import { asBoolean, asText, cancelable, eventValue, invalidOf, isoBound, writeBack } from "../inputs"
import type { A2uiComponentContext, A2uiComponentRenderer } from "../types"

type Mode = "date" | "time" | "datetime"
type DateTimeControl = UiDateInputElement | UiTimeInputElement

/**
 * 三种形态都落到同一个 ISO 8601 值上：
 * - 只有时间 → `TimeInput`
 * - 日期（含「日期 + 时间」）→ `DateInput`，`granularity: "minute"` 就是带时间的输入
 *
 * 没有走日期弹层：`DateInput` 的键盘分段输入在受控场景下更稳，也不需要额外的打开/关闭状态。
 */
export const A2uiDateTimeInput: A2uiComponentRenderer = (ctx) => {
  const root = uiElement<UiFieldElement>("ui-field")
  const label = uiElement("ui-field-label")
  const error = uiElement("ui-field-error")
  // 错误槽常驻：只切文案，提示出现/消失时字段高度不变。
  mergeStyle(error, errorSlotStyle())
  root.append(label, error)

  let mode: Mode | null = null
  let control: DateTimeControl | null = null

  const onValue = (event: Event): void => {
    const write = writeBack((key, value) => ctx.set(key, value), "value", (next) =>
      next == null ? "" : String(next),
    )
    write(eventValue(event), cancelable(event))
  }

  const apply = (view: A2uiComponentContext): void => {
    const withDate = asBoolean(view.values.enableDate)
    const withTime = asBoolean(view.values.enableTime)
    const nextMode: Mode = withDate && withTime ? "datetime" : withTime ? "time" : "date"
    const labelText = stringProp(view.values, "label")
    const current = asText(view.values.value)
    const message = view.errors[0] ?? ""
    const boundMode = nextMode === "time" ? "time" : "date"
    const min = isoBound(view.values.min, boundMode)
    const max = isoBound(view.values.max, boundMode)

    applyAttrs(root, { ...view.dataAttrs, "data-a2ui-mode": nextMode })
    root.invalid = invalidOf(view.valid)
    applyStyle(root, view.weightStyle)

    label.textContent = labelText
    setHidden(label, !labelText)

    if (control && mode !== nextMode) {
      control.remove()
      control = null
    }
    if (!control) {
      mode = nextMode
      control =
        nextMode === "time"
          ? uiElement<UiTimeInputElement>("ui-time-input")
          : uiElement<UiDateInputElement>("ui-date-input")
      control.addEventListener("valuechange", onValue)
      root.insertBefore(control, error)
    }

    // 日期段/时间段的每个输入都是内部生成的，可访问名挂在组合控件上。
    applyAttrs(control, view.ariaAttrs)
    control.min = min
    control.max = max
    if (nextMode === "time") {
      const timeControl = control as UiTimeInputElement
      timeControl.granularity = "minute"
    } else {
      const dateControl = control as UiDateInputElement
      dateControl.granularity = nextMode === "datetime" ? "minute" : "day"
    }
    const nextValue = current || null
    if (control.value !== nextValue) control.value = nextValue

    // 日期 / 时间控件的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉；这里把环染红。
    applyInvalidStyle(control, invalidOf(view.valid))

    setErrorMessage(error, message)
  }

  ctx.watch(apply)
  return root
}
