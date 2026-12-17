import { useState } from "react"
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio"
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle"
import { enumProp, stringProp } from "@ui-sdk-a2ui/core"
import { asBoolean, asStringList, asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
import { chipStyle, chipsGroupStyle, errorSlotStyle } from "../layout"
import { useA2uiNode } from "../reactive"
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
 * chips 的语义就是官方参考实现的 `role="group"` + `button[aria-pressed]`，正好是部件的形态。
 */
export function A2uiChoicePicker({ node }: A2uiNodeProps) {
  const { values, dataAttrs, ariaAttrs, weightStyle, set, valid, errors } = useA2uiNode(node)

  const variant = enumProp(values, "variant", VARIANTS, "mutuallyExclusive")
  const displayStyle = enumProp(values, "displayStyle", DISPLAY_STYLES, "checkbox")
  const label = stringProp(values, "label")
  const multiple = variant === "multipleSelection"
  const filterable = asBoolean(values.filterable)

  const options = optionsOf(values.options)
  const selected = asStringList(values.value)
  const single = selected[0] ?? null

  /** 过滤框是视图状态，不进 dataModel —— agent 改 dataModel 时不该被临时输入影响。 */
  const [filter, setFilter] = useState("")
  const needle = filter.trim().toLowerCase()
  const visibleOptions = needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options

  const onMultiple = writeBack(set, "value", (next) => asStringList(next))
  const onSingle = writeBack(set, "value", (next) => (typeof next === "string" ? [next] : []))
  /** chips 与 checkbox 组回写的都是 `DynamicStringList`，单选/多选由部件的 `multiple` 决定。 */
  const onChips = writeBack(set, "value", (next) => asStringList(next))

  const chips = displayStyle === "chips"

  return (
    <Field
      {...(dataAttrs as Record<string, string>)}
      {...{ "data-a2ui-variant": variant, "data-a2ui-display-style": displayStyle }}
      invalid={invalidOf(valid)}
      style={weightStyle}
    >
      {label ? <FieldLabel>{label}</FieldLabel> : null}

      {filterable ? (
        <Input
          value={filter}
          type="search"
          placeholder={label ? `Filter ${label}` : "Filter options"}
          onValueChange={(next) => setFilter(asText(next))}
        />
      ) : null}

      {chips ? (
        <ToggleGroup
          {...(ariaAttrs as Record<string, string>)}
          value={selected}
          multiple={multiple}
          style={chipsGroupStyle()}
          onValueChange={onChips}
        >
          {visibleOptions.map((option) => (
            <Toggle key={option.value} value={option.value} style={chipStyle()}>
              {option.label}
            </Toggle>
          ))}
        </ToggleGroup>
      ) : multiple ? (
        <CheckboxGroup {...(ariaAttrs as Record<string, string>)} value={selected} onValueChange={onMultiple}>
          {visibleOptions.map((option) => (
            <label key={option.value}>
              <Checkbox value={option.value}>
                <CheckboxIndicator />
              </Checkbox>
              <span>{option.label}</span>
            </label>
          ))}
        </CheckboxGroup>
      ) : (
        <RadioGroup {...(ariaAttrs as Record<string, string>)} value={single} onValueChange={onSingle}>
          {visibleOptions.map((option) => (
            <label key={option.value}>
              <Radio value={option.value}>
                <RadioIndicator />
              </Radio>
              <span>{option.label}</span>
            </label>
          ))}
        </RadioGroup>
      )}

      {visibleOptions.length === 0 ? <span data-a2ui-empty="" hidden /> : null}
      <div style={errorSlotStyle()}>
        {errors.length > 0 ? <FieldError>{errors[0]}</FieldError> : null}
      </div>
    </Field>
  )
}
