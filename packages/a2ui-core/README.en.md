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
| `@ui-sdk-a2ui/core` | `A2uiSurfaceStore`, `ComponentRegistry`, binding and validation helpers, `toWireMessage()`, `A2uiRenderError` |
| `@ui-sdk-a2ui/core/catalog` | `createUiSdkCatalog()`, `uiSdkCatalog`, `uiSdkCatalogJson()`, `UI_SDK_CATALOG_ID` |
| `@ui-sdk-a2ui/core/catalog.json` | The basic catalog as JSON, for loading directly on the agent side |

## Usage (without any UI framework)

```ts
import { A2uiSurfaceStore, ComponentRegistry, toWireMessage } from "@ui-sdk-a2ui/core"

const store = new A2uiSurfaceStore({
  registry,
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
  onError: (issue) => console.warn(issue.code, issue.message),
})

store.process([
  { version: "1.0", createSurface: { surfaceId: "main", catalogId: "https://a2ui.org/specification/v1_0/catalog.json" } },
  { version: "1.0", updateComponents: { surfaceId: "main", components: [/* … */] } },
])

const surface = store.getSurface("main")
console.log(surface?.dataModel)
```

The adapter bridges `surface` changes into its own reactivity (Vue uses `effect` + `shallowRef`).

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
