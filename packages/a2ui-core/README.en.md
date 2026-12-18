# @ui-sdk-a2ui/core

> Community package, not an official release of `@ui-sdk` (vercel-labs/ui).

[简体中文](./README.md) · **English**

The **framework-agnostic core** of A2UI 1.0: the protocol implementation behind
[`@ui-sdk-a2ui/vue`](https://www.npmjs.com/package/@ui-sdk-a2ui/vue), shared by the React and Svelte
adapters as well.

What it does: parse A2UI messages, keep surfaces and dataModels, evaluate `Dynamic*` bindings, run
`@checks`, dispatch actions, and host the catalog plus the bidirectional RPC layer. It **touches no
framework** and renders no DOM — component templates live in the adapter packages.

```bash
npm install @ui-sdk-a2ui/core
```

The compact API reference for LLMs / agents is in [`docs/llms.txt`](./docs/llms.txt).

## Entries

| Import | Contents |
| --- | --- |
| `@ui-sdk-a2ui/core` | `A2uiSurfaceStore`, `ComponentRegistry`, binding and validation helpers, `toWireMessage()`, `A2uiRenderError`, `STACK_GAP` / `cardStyle()` / `errorSlotStyle()` / `buttonStyle()` / `captionStyle()` / `imageVariantStyle()` / `videoStyle()` / `chipsGroupStyle()` / `chipStyle()` (minimal geometry defaults) |
| `@ui-sdk-a2ui/core/catalog` | `createUiSdkCatalog()`, `uiSdkCatalog`, `uiSdkCatalogJson()`, `UI_SDK_CATALOG_ID` |
| `@ui-sdk-a2ui/core/catalog.json` | The basic catalog as JSON, for loading directly on the agent side |

## Usage (without any UI framework)

```ts
import { A2uiSurfaceStore, toWireMessage } from "@ui-sdk-a2ui/core"

const store = new A2uiSurfaceStore({
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
  onError: (issue) => console.warn(issue.code, issue.message),
})

store.process([
  { version: "1.0", createSurface: { surfaceId: "main", catalogId: "https://a2ui.org/specification/v1_0/catalog.json" } },
  { version: "1.0", updateComponents: { surfaceId: "main", components: [/* … */] } },
])

const root = store.getRoot("main")
console.log(store.readData("main", "/name"))
```

The adapter bridges surface changes into its own reactivity (Vue uses `effect` + `shallowRef`).

## With a streaming agent

`updateComponents` and `updateDataModel` are growing messages: the agent-side parser lets them
lengthen chunk by chunk as the model writes. An intermediate state is necessarily incomplete — an
early `root` names children that have not been generated yet, and rewriting a parent leaves the old
components in place (the protocol has no message that removes a single component).

By default every message is checked as a whole tree, so such frames are rejected outright and the
surface only appears on the last message. For a streaming agent, turn on `deferTopology` and call
`checkTopology()` when the agent's block closes:

```ts
const store = new A2uiSurfaceStore({ deferTopology: true, onError: (issue) => report(issue) })

// Deliver every frame: updateComponents / updateDataModel apply under in-progress rules
store.process(message)

// Re-check once the block closes (or the turn ends)
store.checkTopology(done.surfaces)
```

The two phases match `RendererState` in `@a2ui/agent`:

| Phase | Dangling refs | Missing root | Changed component unreachable | Unknown component |
| --- | --- | --- | --- | --- |
| Delivery (`deferTopology`) | allowed, rendered as a placeholder | allowed | allowed | **rejected** |
| `checkTopology()` | **error** | **error** | **error** | — |

`createSurface` is atomic (creating the same surface twice fails), so it is still checked as a whole
tree even with `deferTopology`. Old components left behind by a rewritten parent are **not** errors:
`checkTopology()` only asks whether the components added or replaced since the last check are
reachable. Failures go to `onError` and are not rolled back — the renderer already received them.

## Capability negotiation

The renderer → agent direction has exactly these two read-only calls. The protocol has no inbound
"tell me your capabilities" message, so the handshake goes out over the host's own transport:

```ts
const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
// { "1.0": { supportedCatalogIds: [...], inlineCatalogs?: [...] } }

const snapshot = store.getRendererDataModel() // only surfaces created with sendDataModel
```

- `versions` defaults to `["1.0"]`: this package implements 1.0 only, so no other version belongs in the declaration.
- `includeInlineCatalogs` inlines each catalog's `toJson()`, letting the agent generate payloads for custom components directly.
- `store.addCatalog(catalog)` adds a catalog at runtime. Two boundaries: surfaces that already exist keep
  the catalogs they were created with, and registering the same id again throws `A2uiCatalogError`.
  Change a definition with `uiSdkCatalog.derive({ catalogId })` instead (a derived catalog does not inherit instructions).
- **Function and argument names in a catalog must be UAX #31 identifiers**: `my_fn` works, `my-fn` /
  `a.b` do not. Since `@a2ui/web_core@0.18.0`, `Catalog.fromJson()` rejects the latter outright.

## Custom catalogs

Beyond the 18 basic components, business components are declared with `defineCatalog()`: properties are
written as explicit JSON Schema, and the package only assembles protocol boilerplate (a component's
`component: { const }`, a function's `@call` + `args` envelope) before handing the document to web_core
for validation and `$defs` / union generation.

```ts
import { defineCatalog } from "@ui-sdk-a2ui/core"

const hr = defineCatalog({
  id: "https://example.com/catalogs/hr.json",
  instructions: "Use CostCenterPicker for cost centers.",
  components: [
    {
      name: "CostCenterPicker",
      properties: {
        label: { type: "string" },
        value: { $ref: "common_types.json#/$defs/DynamicString" },
      },
      required: ["label"],
    },
  ],
})

store.addCatalog(hr.toCatalog()) // the renderer now knows the component
store.getRendererCapabilities({ includeInlineCatalogs: true }) // the agent learns it from here
hr.toJson() // write to a file or put it in the prompt
```

Four hard rules:

1. **No TS type → schema derivation.** Properties are explicit JSON Schema; `$ref` accepts only
   `common_types.json#/$defs/<name>` (local `#/$defs/...` is unsupported — inline the schema instead).
2. `$ref` is checked statically here because web_core is **lenient** with unresolved refs: a typo in a
   def name survives `Catalog.fromJson()`, `component.schema`, `validationSchema` and even a real
   render, with the property silently becoming `any`.
3. Component, function and argument names must be UAX #31 identifiers (`my_fn`, not `my-fn`).
4. Catalog and registry must match: `catalogFromRegistry(registry, { id })` builds a catalog from
   `defineA2uiComponent()` entries that carry a `schema` (members without one throw and are named);
   `assertCatalogMatchesRegistry()` is the startup self-check, naming anything extra on either side.

## Host render hooks

`renderText` for `Text` and `renderMediaFallback` for media are **not protocol fields**: they are
host-level switches the agent cannot see. Core only ships the types and `mediaFallbackStateOf()`; the
rendering happens in each adapter.

```ts
import type { A2uiHostHooks } from "@ui-sdk-a2ui/core"

// every adapter instantiates TRender with its own node type
type Hooks = A2uiHostHooks<unknown>
```

`state = { status: "loading" | "error", variant, description?, node }`; returning `null` means "this
state is yours to render natively". The renderer ships no Markdown parser and never invents a
placeholder from the first letter of `description`.


## Minimal geometry defaults

A2UI 1.0 containers are structural only: `Row` / `Column` / `List` have `children` / `justify` /
`align` / `weight` and no `gap` or `padding`; `Card` has only `child` and `weight`. "How much space
goes between rows" is not expressible by the model at all, so a renderer that supplies no default
stacks every field flush. `src/defaults.ts` holds that fallback; all six adapters read the same one,
so switching frameworks never changes spacing:

| Export | Purpose | Variable |
| --- | --- | --- |
| `STACK_GAP` | collapsed fallback gap, `calc(var(--ui-spacing, .25rem) * 3)` i.e. 12px | `--a2ui-gap` |
| `stackGap(kind)` | one tier per `Row` / `Column` / `List`, falling back to `STACK_GAP` | `--a2ui-row-gap`, `--a2ui-column-gap`, `--a2ui-list-gap` |
| `cardStyle()` | `Card` padding, border, radius | `--a2ui-card-padding`, `--a2ui-card-border-{width,style,color}`, `--a2ui-card-border-radius` |
| `errorSlotStyle()` | `min-height` of the field error slot, one line of body text | follows `--ui-font-size` / `--ui-line-height` |
| `invalidFieldStyle(invalid)` | red border + 20% red focus ring for number / date / time / password fields when `@checks` fails; returns `undefined` when `invalid` is `undefined`, writing no inline style | `--a2ui-invalid-border` |
| `buttonStyle(variant)` | `borderless` only: no fill, no border, no padding, text in `--ui-primary` | `--a2ui-button-borderless-{padding,border-width,background,color}` |
| `captionStyle()` | `Text` `variant: "caption"` and media descriptions: one size down, muted | `--a2ui-text-caption-{font-size,color}` |
| `imageVariantStyle(variant)` | the six `Image` shapes (icon / avatar / smallFeature / largeFeature / header); `header` sets height only, width stays with the host | `--a2ui-image-{icon,avatar,small-feature,large-feature,header}-size` |
| `videoStyle()` | `Video` `display: block`, full width, auto height | `--a2ui-video-width` |
| `chipsGroupStyle()` | `ChoicePicker` `chips` container: wrap, gaps between chips | `--a2ui-choicepicker-gap` |
| `chipStyle()` | one chip: undo the segmented join, radius back to the base token | `--a2ui-choicepicker-chip-border-radius` |

The rule is "geometry only where the component is unusable without it", no design tokens:
background, font and colour stay with the host. Each value sits behind an `--a2ui-*` variable, so one
line takes over or turns it off (`--a2ui-gap: 0`). Fallbacks are anchored to `@ui-sdk/core`'s
`--ui-*`, so they hold with or without `web.css`; the border-colour fallback only applies when
`web.css` is absent.

The test is "**does the component already have this?**": `Button` `default` / `primary`, `ToggleGroup`
colour and pressed state, and `Card` background are all decided by `@ui-sdk` components and the renderer
writes none of it. Only the places where the protocol field exists but the component has no matching
capability — `borderless` with no `data-variant`, `caption` with no font step, `Image` shapes, `Video`
block width, chips wrapping — get patched here once, shared by all six adapters.

That is why `borderless` **cannot** be restyled through `@ui-sdk/core`: its `web.css` only defines
`data-variant="solid"` and `"destructive"`, there is no `ghost`. Adjust that one tier through
`--a2ui-button-borderless-*` (e.g. `--a2ui-button-borderless-color: var(--ui-destructive)`).

The error slot is **always present**: `@checks` is evaluated live, and without a reserved slot every
message reflows the field and any `align: "center"` row. With an empty line always there, only the
text changes and the height stays put.

Validation results are **not passed to the components as-is**: they go through
`revealOf(validation, touched, value)` first. The protocol carries only the `@checks` result, never
"has the user touched this field", and a freshly generated form has empty required fields whose
checks fail immediately — forwarding that verbatim paints an all-red form with "required" under
every field the moment it appears. Two things decide the reveal:

- `touched`: the user wrote to this field (each adapter's node view sets it inside `set()`);
- the field has content (`hasFieldContent`): an agent-prefilled value that fails checks should
  surface right away.

When neither holds the result is `invalid: undefined` / `message: undefined`; `valid` / `errors`
still carry the raw outcome. Submit-level validation is not here — the agent decides once it receives
the action, with the whole dataModel in hand. All six node views expose `touched` / `invalid` /
`message`; field components consume the latter two.

`cardStyle()` / `buttonStyle()` write `border-width` / `border-style` / `border-color` instead of the
`border` shorthand: with a `var()` inside the shorthand, some CSSOM implementations (jsdom and Chromium)
drop the **whole inline style attribute** — not just the border: `padding` and `background` vanish with
it and the resolved `style` becomes `null`. Adapters that build HTML strings (Svelte, Web) hit this most.

For the same reason `Card`'s `padding` is inline: `[data-a2ui-component="Card"] { padding: 18px }` in
host CSS **does not apply**, a class selector never beats inline. Use `--a2ui-card-padding`.

### Where the gap is set

Three levels, any of them works, the upper one wins:

```text
--a2ui-row-gap / --a2ui-column-gap / --a2ui-list-gap
        ↓ else
--a2ui-gap
        ↓ else
calc(var(--ui-spacing, .25rem) * 3)      /* ui-sdk's 4px grid × 3 = 12px */
```

Why three tiers instead of a single `--a2ui-gap`: one screen rarely wants one number — fields side by
side want to be tight, a vertical stack of field groups wants air, list items have their own rhythm.
The official Lit reference implementation splits by container the same way
(`--a2ui-row-gap` / `--a2ui-column-gap` / `--a2ui-list-gap`, 16px by default, 8px for vertical lists).

**Variables only — `[data-a2ui-component="Row"] { gap: … }` cannot win**: the gap is an inline style,
so a class selector loses to it; the variable is the only way in.

#### Recipe 1: form column gap (a vertical stack of fields)

```css
:root { --a2ui-column-gap: 1.25rem; }   /* 12px by default, 20px between field groups */
```

#### Recipe 2: form row gap (several fields on one line)

```css
:root { --a2ui-row-gap: 0.75rem; }      /* 12px between side-by-side fields */
```

For equal widths, have the agent put `weight` on each field (→ `flex-grow`): it is the only ratio the
protocol can express, and the renderer never guesses it.

#### Recipe 3: action button row

```css
/* a button-only row wants a tighter gap; `:has()` separates it from field rows */
[data-a2ui-component="Row"]:has(> [data-a2ui-component="Button"]) {
  --a2ui-row-gap: 0.5rem;
}
```

#### Recipe 4: list items

```css
:root { --a2ui-list-gap: 0.25rem; }     /* tighter for a table-like list */
```

`List` has its own tier and does not follow `--a2ui-row-gap`: its direction comes from `direction`,
which is not the same thing as the `Row` on the page.

#### Recipe 5: one surface only

```css
[data-surface-id="checkout"] { --a2ui-column-gap: 1rem; }
```

#### Recipe 6: only inside cards

```css
[data-a2ui-component="Card"] > [data-a2ui-component="Column"] { --a2ui-column-gap: 0.75rem; }
```

#### Recipe 7: turn it all off and use sibling margins

```css
:root { --a2ui-gap: 0; }

[data-a2ui-component="Row"] > * + * { margin-left: 0.75rem; }
[data-a2ui-component="Column"] > * + * { margin-top: 1rem; }
```

`--a2ui-gap` is the only single lever that clears all three tiers; zeroing the three separately does
the same.

#### Recipe 8: change the scale globally

```css
:root { --ui-spacing: 0.3rem; }         /* the 4px grid base, .25rem by default */
```

`--ui-spacing` is also used inside `@ui-sdk/core` widgets; touch it only if you mean the whole UI.

**There is no `data-a2ui-id`**: you cannot select "the third Column". To give one piece of structure
its own spacing, either scope by `data-surface-id` or make that structure a semantic component.

### Semantic components: fold a fixed composition into one component

What actually stabilises spacing is not more CSS special cases but moving "icon + text", "button
group", "form section" into components of your own: the internal structure is decided by the
component and the spacing lives inside it, leaving `Row` / `Column` defaults at "just don't glue them
together". `IconText`, `ButtonGroup` and `FormSection` in
`apps/a2ui-vue-demo/src/demo/biz/` are three minimal examples (schema and component side by side,
registered through `catalogFromRegistry`).

## Hard constraint

Nothing under `src/**` may `import "vue"` or reference `.vue`. A source-scanning test in core guards
this: the protocol is implemented once, adapters only write templates.

## Bidirectional RPC

Outbound messages are normalised to `A2uiOutboundMessage` (`action` / `callAgentFunction` /
`rendererFunctionResponse` / `error`); the host turns each into a 1.0 envelope with `toWireMessage()`.
The other direction uses `process()` (background) or `processAsync()` (awaitable, accepts
`userActivated`). With no outbound receiver, a remote call fails at once with `NO_OUTBOUND` instead of
waiting for a timeout.

## Version

`0.1.0-beta.2` targets A2UI **1.0**. 0.9 / 0.9.1 are not supported.

Apache-2.0.
