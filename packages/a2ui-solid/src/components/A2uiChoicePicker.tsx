import { createSignal, For, Show } from "solid-js"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/solid/radio"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, asStringList, asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { chipStyle, chipsGroupStyle, errorSlotStyle } from "../layout"
import { createA2uiNode } from "../reactive"
import type { A2uiNodeProps } from "../types"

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
 * 单选走 `RadioGroup`，多选走 `CheckboxGroup`，`displayStyle: "chips"` 走 `ToggleGroup`：
 * chips 的语义就是 `role="group"` + `button[aria-pressed]`，正好是部件的形态。
 */
export function A2uiChoicePicker(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  const variant = () => enumProp(view.values(), "variant", VARIANTS, "mutuallyExclusive")
  const displayStyle = () => enumProp(view.values(), "displayStyle", DISPLAY_STYLES, "checkbox")
  const label = () => stringProp(view.values(), "label")
  const multiple = () => variant() === "multipleSelection"
  const filterable = () => asBoolean(view.values().filterable)

  const options = () => optionsOf(view.values().options)
  const selected = () => asStringList(view.values().value)
  const single = () => selected()[0] ?? null

  /** 过滤框是视图状态，不进 dataModel —— agent 改 dataModel 时不该被临时输入影响。 */
  const [filter, setFilter] = createSignal("")
  const visibleOptions = () => {
    const needle = filter().trim().toLowerCase()
    return needle ? options().filter((option) => option.label.toLowerCase().includes(needle)) : options()
  }

  const onMultiple = writeBack(view.set, "value", (next) => asStringList(next))
  const onSingle = writeBack(view.set, "value", (next) => (typeof next === "string" ? [next] : []))
  /** chips 与 checkbox 组回写的都是 `DynamicStringList`，单选/多选由部件的 `multiple` 决定。 */
  const onChips = writeBack(view.set, "value", (next) => asStringList(next))

  return (
    <Field
      {...view.dataAttrs()}
      data-a2ui-variant={variant()}
      data-a2ui-display-style={displayStyle()}
      invalid={invalidOf(view.valid())}
      style={view.weightStyle()}
    >
      <Show when={label()}>{(name) => <FieldLabel>{name()}</FieldLabel>}</Show>

      <Show when={filterable()}>
        <Input
          value={filter()}
          type="search"
          placeholder={label() ? `Filter ${label()}` : "Filter options"}
          onValueChange={(next) => setFilter(asText(next))}
        />
      </Show>

      <Show when={displayStyle() === "chips"}>
        <ToggleGroup
          {...view.ariaAttrs()}
          value={selected()}
          multiple={multiple()}
          style={chipsGroupStyle()}
          onValueChange={onChips}
        >
          <For each={visibleOptions()}>
            {(option) => (
              <Toggle value={option.value} style={chipStyle()}>
                {option.label}
              </Toggle>
            )}
          </For>
        </ToggleGroup>
      </Show>

      <Show when={displayStyle() !== "chips"}>
        <Show
          when={multiple()}
          fallback={
            <RadioGroup {...view.ariaAttrs()} value={single()} onValueChange={onSingle}>
              <For each={visibleOptions()}>
                {(option) => (
                  <label>
                    <Radio value={option.value}>
                      <RadioIndicator />
                    </Radio>
                    <span>{option.label}</span>
                  </label>
                )}
              </For>
            </RadioGroup>
          }
        >
          <CheckboxGroup {...view.ariaAttrs()} value={selected()} onValueChange={onMultiple}>
            <For each={visibleOptions()}>
              {(option) => (
                <label>
                  <Checkbox value={option.value}>
                    <CheckboxIndicator />
                  </Checkbox>
                  <span>{option.label}</span>
                </label>
              )}
            </For>
          </CheckboxGroup>
        </Show>
      </Show>

      <Show when={visibleOptions().length === 0}>
        <span data-a2ui-empty="" hidden />
      </Show>
      <div style={errorSlotStyle()}>
        <Show when={view.errors().length > 0}>
          <FieldError>{view.errors()[0]}</FieldError>
        </Show>
      </div>
    </Field>
  )
}
