import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/react/number-input"
import { PasswordInput, PasswordInputControl } from "@ui-sdk/react/password-input"
import { Textarea } from "@ui-sdk/react/textarea"
import type { CSSProperties } from "react"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle, invalidFieldStyle } from "../layout"
import { useA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

const VARIANTS = ["shortText", "longText", "number", "obscured"] as const

/** `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput`。 */
export function A2uiTextField({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(node)

  const variant = enumProp(values, "variant", VARIANTS, "shortText")
  const label = stringProp(values, "label")
  const placeholder = stringProp(values, "placeholder")
  const text = asText(values.value)

  /** `variant: "number"` 的 `value` 在协议里仍是字符串；这里只做边界转换，dataModel 保持字符串。 */
  const raw = text.trim()
  const parsed = raw ? Number(raw) : Number.NaN
  const numeric = Number.isFinite(parsed) ? parsed : null

  const onText = writeBack(set, "value", asText)
  const onNumber = writeBack(set, "value", (next) => (next == null ? "" : String(next)))
  const inputAttrs = ariaAttrs as Record<string, string>

  /** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
  const invalid = invalidOf(valid)
  const invalidStyle = invalidFieldStyle(invalid) as CSSProperties | undefined

  return (
    <Field
      {...(dataAttrs as Record<string, string>)}
      {...{ "data-a2ui-variant": variant }}
      invalid={invalid}
      style={weightStyle}
    >
      {label ? <FieldLabel>{label}</FieldLabel> : null}

      {variant === "longText" ? (
        <Textarea {...inputAttrs} value={text} placeholder={placeholder} onValueChange={onText} />
      ) : variant === "number" ? (
        <NumberInput value={numeric} onValueChange={onNumber}>
          <NumberInputGroup {...inputAttrs}>
            <NumberInputControl placeholder={placeholder} style={invalidStyle} />
          </NumberInputGroup>
        </NumberInput>
      ) : variant === "obscured" ? (
        <PasswordInput value={text} autoComplete="off" style={invalidStyle} onValueChange={onText}>
          {/* 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。 */}
          <PasswordInputControl {...inputAttrs} placeholder={placeholder} {...{ "data-agent-secret": "" }} />
        </PasswordInput>
      ) : (
        <Input {...inputAttrs} value={text} placeholder={placeholder} onValueChange={onText} />
      )}

      <div style={errorSlotStyle()}>
        {errors.length > 0 ? <FieldError>{errors[0]}</FieldError> : null}
      </div>
    </Field>
  )
}
