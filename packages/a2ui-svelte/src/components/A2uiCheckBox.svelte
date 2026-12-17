<script lang="ts">
  import { Checkbox, CheckboxIndicator } from "@ui-sdk/svelte/checkbox"
  import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field"
  import { stringProp, type ComponentNode } from "@ui-sdk-a2ui/core"
  import { asBoolean, invalidOf, writeBack } from "@ui-sdk-a2ui/core"
  import { styleOf, useA2uiNode } from "../reactive.svelte"
  import { errorSlotStyle } from "../layout"

  let { node }: { node: ComponentNode } = $props()

  const view = useA2uiNode(() => node)

  const label = $derived(stringProp(view.values, "label"))
  const checked = $derived(asBoolean(view.values.value))
  const onChecked = writeBack(view.set, "value", (next) => next === true)
</script>

<!-- `Field` + `Checkbox`；`value` 是 `DynamicBoolean`，写回布尔而不是字符串。 -->
<Field {...view.dataAttrs} invalid={invalidOf(view.valid)} style={styleOf(view.weightStyle)}>
  <!-- FieldLabel 放在控件之后：点标签切换勾选，这是 ui-sdk 在 Field 内约定的顺序。 -->
  <Checkbox {...view.ariaAttrs} {checked} onCheckedChange={onChecked}>
    <CheckboxIndicator />
  </Checkbox>
  {#if label}<FieldLabel>{label}</FieldLabel>{/if}
  <div style={styleOf(errorSlotStyle())}>
    {#if view.errors.length > 0}<FieldError>{view.errors[0]}</FieldError>{/if}
  </div>
</Field>
