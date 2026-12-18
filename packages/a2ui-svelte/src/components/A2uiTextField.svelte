<script lang="ts">
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import { Input } from "@ui-sdk/svelte/input"
  import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/svelte/number-input"
  import { PasswordInput, PasswordInputControl } from "@ui-sdk/svelte/password-input"
  import { Textarea } from "@ui-sdk/svelte/textarea"
  import { enumProp, stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { asText, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode } from "../reactive.svelte"
  import { errorSlotStyle, invalidFieldStyle } from "../layout"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const VARIANTS = ["shortText", "longText", "number", "obscured"] as const

  const variant = $derived(enumProp(view.values, "variant", VARIANTS, "shortText"))
  const label = $derived(stringProp(view.values, "label"))
  const placeholder = $derived(stringProp(view.values, "placeholder"))
  const text = $derived(asText(view.values.value))

  /** `variant: "number"` 的 `value` 在协议里仍是字符串；这里只做边界转换，dataModel 保持字符串。 */
  const numeric = $derived.by(() => {
    const raw = text.trim()
    const parsed = raw ? Number(raw) : Number.NaN
    return Number.isFinite(parsed) ? parsed : null
  })

  const onText = writeBack(view.set, "value", asText)
  const onNumber = writeBack(view.set, "value", (next) => (next == null ? "" : String(next)))

  /** `@checks` 失败时的 invalid 状态，以及要补到部件上的红边 / 淡红环。 */
  const invalid = $derived(invalidOf(view.valid))
  const invalidStyle = $derived(styleOf(invalidFieldStyle(invalid)))
</script>

<!-- `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput`。 -->
<Field
  {...view.dataAttrs}
  data-a2ui-variant={variant}
  invalid={invalid}
  style={styleOf(view.weightStyle)}
>
  {#if label}<FieldLabel>{label}</FieldLabel>{/if}

  {#if variant === "longText"}
    <Textarea {...view.ariaAttrs} value={text} {placeholder} onValueChange={onText} />
  {:else if variant === "number"}
    <NumberInput value={numeric} onValueChange={onNumber}>
      <NumberInputGroup {...view.ariaAttrs}>
        <NumberInputControl {placeholder} style={invalidStyle} />
      </NumberInputGroup>
    </NumberInput>
  {:else if variant === "obscured"}
    <PasswordInput value={text} autoComplete="off" style={invalidStyle} onValueChange={onText}>
      <!-- 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。 -->
      <PasswordInputControl {...view.ariaAttrs} {placeholder} data-agent-secret="" />
    </PasswordInput>
  {:else}
    <Input {...view.ariaAttrs} value={text} {placeholder} onValueChange={onText} />
  {/if}

  <div style={styleOf(errorSlotStyle())}>
    {#if view.errors.length > 0}<FieldError>{view.errors[0]}</FieldError>{/if}
  </div>
</Field>
