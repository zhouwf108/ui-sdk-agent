import { Match, Show, Switch } from "solid-js"
import { DateInput } from "@ui-sdk/solid/date-input"
import { Field, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { TimeInput } from "@ui-sdk/solid/time-input"
import { stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, asText, invalidOf, isoBound, writeBack } from "@ui-sdk-a2ui/core"
import { errorSlotStyle, invalidFieldStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

/**
 * 三种形态都落到同一个 ISO 8601 值上：
 * - 只有时间 → `TimeInput`
 * - 日期（含「日期 + 时间」）→ `DateInput`，`granularity: "minute"` 就是带时间的输入
 *
 * 没有走日期弹层：`DateInput` 的键盘分段输入在受控场景下更稳，也不需要额外的打开/关闭状态。
 */
export function A2uiDateTimeInput(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const label = () => stringProp(view.values(), "label")
  const withDate = () => asBoolean(view.values().enableDate)
  const withTime = () => asBoolean(view.values().enableTime)
  const mode = () => (withDate() && withTime() ? "datetime" : withTime() ? "time" : "date")

  const current = () => asText(view.values().value)
  const min = () => isoBound(view.values().min, mode() === "time" ? "time" : "date")
  const max = () => isoBound(view.values().max, mode() === "time" ? "time" : "date")

  /** 协议里没设时是空串；部件用 `null` 表示"还没填"。 */
  const onValue = writeBack(view.set, "value", (next) => (next == null ? "" : String(next)))

  /** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
  const invalidStyle = () => invalidFieldStyle(invalidOf(view.valid()))

  return (
    <Field
      {...view.dataAttrs()}
      data-a2ui-mode={mode()}
      invalid={invalidOf(view.valid())}
      style={view.weightStyle()}
    >
      <Show when={label()}>{(name) => <FieldLabel>{name()}</FieldLabel>}</Show>

      <Switch>
        <Match when={mode() === "time"}>
          <TimeInput
            {...view.ariaAttrs()}
            value={current() || null}
            granularity="minute"
            min={min()}
            max={max()}
            style={invalidStyle()}
            onValueChange={onValue}
          />
        </Match>
        <Match when={true}>
          <DateInput
            {...view.ariaAttrs()}
            value={current() || null}
            granularity={mode() === "datetime" ? "minute" : "day"}
            min={min()}
            max={max()}
            style={invalidStyle()}
            onValueChange={onValue}
          />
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
