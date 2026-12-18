import { Match, Show, Switch } from "solid-js"
import { Field, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/solid/number-input"
import { PasswordInput, PasswordInputControl } from "@ui-sdk/solid/password-input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle, invalidFieldStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

const VARIANTS = ["shortText", "longText", "number", "obscured"] as const

/** `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput`。 */
export function A2uiTextField(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const variant = () => enumProp(view.values(), "variant", VARIANTS, "shortText")
  const label = () => stringProp(view.values(), "label")
  const placeholder = () => stringProp(view.values(), "placeholder")
  const text = () => asText(view.values().value)

  /** `variant: "number"` 的 `value` 在协议里仍是字符串；这里只做边界转换，dataModel 保持字符串。 */
  const numeric = () => {
    const raw = text().trim()
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  }

  const onText = writeBack(view.set, "value", asText)
  const onNumber = writeBack(view.set, "value", (next) => (next == null ? "" : String(next)))

  /** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
  const invalidStyle = () => invalidFieldStyle(invalidOf(view.valid()))

  return (
    <Field
      {...view.dataAttrs()}
      data-a2ui-variant={variant()}
      invalid={invalidOf(view.valid())}
      style={view.weightStyle()}
    >
      <Show when={label()}>{(name) => <FieldLabel>{name()}</FieldLabel>}</Show>

      <Switch>
        <Match when={variant() === "longText"}>
          <Textarea {...view.ariaAttrs()} value={text()} placeholder={placeholder()} onValueChange={onText} />
        </Match>
        <Match when={variant() === "number"}>
          <NumberInput value={numeric()} onValueChange={onNumber}>
            <NumberInputGroup {...view.ariaAttrs()}>
              <NumberInputControl placeholder={placeholder()} style={invalidStyle()} />
            </NumberInputGroup>
          </NumberInput>
        </Match>
        <Match when={variant() === "obscured"}>
          <PasswordInput value={text()} autoComplete="off" style={invalidStyle()} onValueChange={onText}>
            {/* 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。 */}
            <PasswordInputControl {...view.ariaAttrs()} placeholder={placeholder()} data-agent-secret="" />
          </PasswordInput>
        </Match>
        <Match when={true}>
          <Input {...view.ariaAttrs()} value={text()} placeholder={placeholder()} onValueChange={onText} />
        </Match>
      </Switch>

      <div style={errorSlotStyle()}>
        <Show when={view.errors().length > 0}>
          <FieldError>{view.errors()[0]}</FieldError>
        </Show>
      </div>
    </Field>
  )
}
