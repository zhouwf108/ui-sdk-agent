<script lang="ts">
  import { DateInput } from "@ui-sdk/svelte/date-input"
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import { TimeInput } from "@ui-sdk/svelte/time-input"
  import { stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { asBoolean, asText, invalidOf, isoBound, writeBack } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode } from "../reactive.svelte"
  import { errorSlotStyle, invalidFieldStyle } from "../layout"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const label = $derived(stringProp(view.values, "label"))
  const withDate = $derived(asBoolean(view.values.enableDate))
  const withTime = $derived(asBoolean(view.values.enableTime))
  const mode = $derived(withDate && withTime ? "datetime" : withTime ? "time" : "date")

  const current = $derived(asText(view.values.value))
  const min = $derived(isoBound(view.values.min, mode === "time" ? "time" : "date"))
  const max = $derived(isoBound(view.values.max, mode === "time" ? "time" : "date"))

  /** 协议里没设时是空串；部件用 `null` 表示"还没填"。 */
  const onValue = writeBack(view.set, "value", (next) => (next == null ? "" : String(next)))

  /** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
  const invalid = $derived(invalidOf(view.valid))
  const invalidStyle = $derived(styleOf(invalidFieldStyle(invalid)))
</script>

<!--
  三种形态都落到同一个 ISO 8601 值上：
  - 只有时间 → `TimeInput`
  - 日期（含「日期 + 时间」）→ `DateInput`，`granularity: "minute"` 就是带时间的输入

  没有走日期弹层：`DateInput` 的键盘分段输入在受控场景下更稳，也不需要额外的打开/关闭状态。
-->
<Field
  {...view.dataAttrs}
  data-a2ui-mode={mode}
  invalid={invalid}
  style={styleOf(view.weightStyle)}
>
  {#if label}<FieldLabel>{label}</FieldLabel>{/if}

  {#if mode === "time"}
    <TimeInput
      {...view.ariaAttrs}
      value={current || null}
      granularity="minute"
      {min}
      {max}
      style={invalidStyle}
      onValueChange={onValue}
    />
  {:else}
    <DateInput
      {...view.ariaAttrs}
      value={current || null}
      granularity={mode === "datetime" ? "minute" : "day"}
      {min}
      {max}
      style={invalidStyle}
      onValueChange={onValue}
    />
  {/if}

  <div style={styleOf(errorSlotStyle())}>
    {#if view.errors.length > 0}<FieldError>{view.errors[0]}</FieldError>{/if}
  </div>
</Field>
