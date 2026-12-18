import { DateInput } from "@ui-sdk/react/date-input"
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { TimeInput } from "@ui-sdk/react/time-input"
import type { CSSProperties } from "react"
import { stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, asText, invalidOf, isoBound, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle, invalidFieldStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 三种形态都落到同一个 ISO 8601 值上：
 * - 只有时间 → `TimeInput`
 * - 日期（含「日期 + 时间」）→ `DateInput`，`granularity: "minute"` 就是带时间的输入
 *
 * 没有走日期弹层：`DateInput` 的键盘分段输入在受控场景下更稳，也不需要额外的打开/关闭状态。
 */
export function A2uiDateTimeInput({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(node)

  const label = stringProp(values, "label")
  const withDate = asBoolean(values.enableDate)
  const withTime = asBoolean(values.enableTime)
  const mode = withDate && withTime ? "datetime" : withTime ? "time" : "date"

  const current = asText(values.value)
  const min = isoBound(values.min, mode === "time" ? "time" : "date")
  const max = isoBound(values.max, mode === "time" ? "time" : "date")

  /** 协议里没设时是空串；部件用 `null` 表示"还没填"。 */
  const onValue = writeBack(set, "value", (next) => (next == null ? "" : String(next)))
  const partAttrs = ariaAttrs as Record<string, string>

  /** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
  const invalid = invalidOf(valid)
  const invalidStyle = invalidFieldStyle(invalid) as CSSProperties | undefined

  return (
    <Field
      {...(dataAttrs as Record<string, string>)}
      {...{ "data-a2ui-mode": mode }}
      invalid={invalid}
      style={weightStyle}
    >
      {label ? <FieldLabel>{label}</FieldLabel> : null}

      {mode === "time" ? (
        <TimeInput
          {...partAttrs}
          value={current || null}
          granularity="minute"
          min={min}
          max={max}
          style={invalidStyle}
          onValueChange={onValue}
        />
      ) : (
        <DateInput
          {...partAttrs}
          value={current || null}
          granularity={mode === "datetime" ? "minute" : "day"}
          min={min}
          max={max}
          style={invalidStyle}
          onValueChange={onValue}
        />
      )}

      <div style={errorSlotStyle()}>
        {errors.length > 0 ? <FieldError>{errors[0]}</FieldError> : null}
      </div>
    </Field>
  )
}
