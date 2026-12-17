<script lang="ts">
  import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/svelte/checkbox"
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import { Input } from "@ui-sdk/svelte/input"
  import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/svelte/radio"
  import { Toggle, ToggleGroup } from "@ui-sdk/svelte/toggle"
  import { enumProp, stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { asBoolean, asStringList, asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode } from "../reactive.svelte"
  import { chipStyle, chipsGroupStyle, errorSlotStyle } from "../layout"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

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

  const variant = $derived(enumProp(view.values, "variant", VARIANTS, "mutuallyExclusive"))
  const displayStyle = $derived(enumProp(view.values, "displayStyle", DISPLAY_STYLES, "checkbox"))
  const label = $derived(stringProp(view.values, "label"))
  const multiple = $derived(variant === "multipleSelection")
  const filterable = $derived(asBoolean(view.values.filterable))

  const options = $derived(optionsOf(view.values.options))
  const selected = $derived(asStringList(view.values.value))
  const single = $derived(selected[0] ?? null)

  /** 过滤框是视图状态，不进 dataModel —— agent 改 dataModel 时不该被临时输入影响。 */
  let filter = $state("")
  const needle = $derived(filter.trim().toLowerCase())
  const visibleOptions = $derived(
    needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options,
  )

  const onMultiple = writeBack(view.set, "value", (next) => asStringList(next))
  const onSingle = writeBack(view.set, "value", (next) => (typeof next === "string" ? [next] : []))
  /** chips 与 checkbox 组回写的都是 `DynamicStringList`，单选/多选由部件的 `multiple` 决定。 */
  const onChips = writeBack(view.set, "value", (next) => asStringList(next))

  const chips = $derived(displayStyle === "chips")
</script>

<!-- 单选走 `RadioGroup`，多选走 `CheckboxGroup`；`value` 是 `DynamicStringList`。 -->
<Field
  {...view.dataAttrs}
  data-a2ui-variant={variant}
  data-a2ui-display-style={displayStyle}
  invalid={invalidOf(view.valid)}
  style={styleOf(view.weightStyle)}
>
  {#if label}<FieldLabel>{label}</FieldLabel>{/if}

  {#if filterable}
    <Input
      value={filter}
      type="search"
      placeholder={label ? `Filter ${label}` : "Filter options"}
      onValueChange={(next) => (filter = asText(next))}
    />
  {/if}

  {#if chips}
    <!-- chips 的语义就是 role="group" + button[aria-pressed]，正好是底座的 ToggleGroup。 -->
    <ToggleGroup
      {...view.ariaAttrs}
      value={selected}
      multiple={multiple}
      style={styleOf(chipsGroupStyle())}
      onValueChange={onChips}
    >
      {#each visibleOptions as option (option.value)}
        <Toggle value={option.value} style={styleOf(chipStyle())}>{option.label}</Toggle>
      {/each}
    </ToggleGroup>
  {:else if multiple}
    <CheckboxGroup {...view.ariaAttrs} value={selected} onValueChange={onMultiple}>
      {#each visibleOptions as option (option.value)}
        <label>
          <Checkbox value={option.value}>
            <CheckboxIndicator />
          </Checkbox>
          <span>{option.label}</span>
        </label>
      {/each}
    </CheckboxGroup>
  {:else}
    <RadioGroup {...view.ariaAttrs} value={single} onValueChange={onSingle}>
      {#each visibleOptions as option (option.value)}
        <label>
          <Radio value={option.value}>
            <RadioIndicator />
          </Radio>
          <span>{option.label}</span>
        </label>
      {/each}
    </RadioGroup>
  {/if}

  {#if visibleOptions.length === 0}<span data-a2ui-empty="" hidden></span>{/if}
  <div style={styleOf(errorSlotStyle())}>
    {#if view.errors.length > 0}<FieldError>{view.errors[0]}</FieldError>{/if}
  </div>
</Field>
