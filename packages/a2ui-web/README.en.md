# @ui-sdk-a2ui/web

> Community package, not an official release of `@ui-sdk` (vercel-labs/ui).

[简体中文](./README.md) · **English**

Renders **A2UI 1.0** declarative JSON produced by an agent into
[`@ui-sdk/web`](https://ui-sdk.dev) custom elements.

This adapter has **no framework runtime**: no Vue, React, Svelte, Solid or Angular — only the DOM
and elements such as `<ui-button>` / `<ui-input>` / `<ui-dialog>`. It fits:

- plain HTML / server-rendered pages (Thymeleaf, Rails, Django, Go templates) that want A2UI directly;
- hosts that already own their state management and do not want a second framework;
- micro-frontends that only need to mount one A2UI surface.

The compact integration guide for LLMs / agents (API table, RPC rules, boundaries) is
[`docs/llms.txt`](./docs/llms.txt), shipped with the package.

```ts
import { createA2ui, toWireMessage } from "@ui-sdk-a2ui/web"

const a2ui = createA2ui({
  onAction: (action) => sendToAgent(action),
  onError: (issue) => console.warn(issue.code, issue.message),
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
})

const unmount = a2ui.mount("main", document.getElementById("surface")!)
a2ui.process(messagesFromAgent) // createSurface / updateComponents / updateDataModel / deleteSurface
// teardown: unmount()
```

## Install

```bash
pnpm add @ui-sdk-a2ui/web @ui-sdk/web @ui-sdk/core
```

`@ui-sdk/web` and `@ui-sdk/core` are peer dependencies (from `0.1.0-beta.25`) installed by the
host — there must be exactly one instance of the custom elements and of the protocol layer.

The package entry statically imports the `@ui-sdk/web/*` side-effect entries this adapter needs, so
the host does **not** have to import parts one by one:

```ts
import "@ui-sdk-a2ui/web" // entry side effect: registers <ui-button> / <ui-input> / <ui-dialog> …
```

That is why `sideEffects` is `["./dist/index.js"]` and not `false`. Setting it back to `false` lets
bundlers tree-shake those imports away, and the runtime ends up with unregistered, empty tags.

## API

```ts
const a2ui = createA2ui({
  catalogs,        // uiSdkCatalog by default; pass a derived catalog
  components,      // additional / overriding custom component definitions
  registry,        // reuse one registry (shared micro-frontend)
  onAction,        // semantic hook: actions dispatched by controls
  onOutbound,      // transport sink: action / callAgentFunction / rendererFunctionResponse / error
  onError,         // validation, processing, rendering and RPC failures
  agentCallTimeoutMs,
  strict,          // true by default
})
```

| Member | Purpose |
| --- | --- |
| `store` | `A2uiSurfaceStore`: message delivery, data model reads, surface lifecycle |
| `registry` | `ComponentRegistry`: component name → `(ctx) => Element` |
| `process(messages)` | Deliver one message or one batch synchronously |
| `processAsync(messages)` | Await `callRendererFunction` in the batch |
| `mount(surfaceId, el)` | Append a `div[data-a2ui-surface]` to `el`; returns a **real** unmount function |
| `createSurface(surfaceId)` | Returns an element you insert yourself (with `destroy()`) |
| `defineSurfaceElement(tag?)` | Register a custom element that reads `surface-id` |

The unmount function from `mount()` cancels the surface and action subscriptions, stops every node
effect, runs component cleanups in reverse order (for example closing an open `<ui-dialog>`) and
removes the DOM. Removing the element from the document alone does **not** release subscriptions;
call the unmount function or `destroy()`.

One page can host several surfaces; after `deleteSurface` both the DOM and the internal state of
that surface are gone.

## Plain HTML pages

```ts
const a2ui = createA2ui({ onOutbound: … })
a2ui.defineSurfaceElement() // default tag: a2ui-surface
```

```html
<a2ui-surface surface-id="checkout"></a2ui-surface>
```

The element reads the `surface-id` attribute (or the `element.surfaceId` property) and uses the
store / registry of the `createA2ui()` call that registered it; set `element.renderer = otherA2ui`
to switch renderers. Registering the same tag twice throws `A2uiRenderError` explaining the
conflict instead of silently overriding. A missing `surface-id` or renderer also throws rather than
rendering an empty shell.

## The 18 basic catalog components

| Component | DOM / upstream element |
| --- | --- |
| `Text` | `<span data-variant="body\|caption">` |
| `Image` | native `<img>`, `fit` → `object-fit`, `description` → `alt` |
| `Icon` | inline `<svg>` (59 enum names, or `{ svgPath }`) |
| `Video` / `AudioPlayer` | native `<video>` / `<audio>`, URL checked against a scheme allowlist |
| `Row` / `Column` / `List` / `Card` | layout `div`s (flex / scroll / grouping) |
| `Tabs` | `ui-tabs` + `ui-tabs-list` / `ui-tabs-tab` / `ui-tabs-panel` |
| `Modal` | `ui-dialog` + `ui-dialog-backdrop` / `ui-dialog-content` / `ui-dialog-close` |
| `Divider` | `ui-separator` |
| `Button` | `ui-button` + an inner `<button>` driving the A2UI action |
| `TextField` | `ui-field` + `ui-input` / `ui-textarea` / `ui-number-input` / `ui-password-input` |
| `CheckBox` | `ui-field` + `ui-checkbox` (writes a boolean back) |
| `ChoicePicker` | `ui-field` + `ui-radio-group` / `ui-checkbox-group` |
| `Slider` | `ui-field` + `ui-slider` (`steps` is a division count) |
| `DateTimeInput` | `ui-field` + `ui-date-input` / `ui-time-input` |

The semantic rules match the other adapters:

- `data-a2ui-component` / `data-a2ui-state` stay on the component root, for tests and host styling;
- `aria-*` lands on the real control (`<ui-button>` is a `display: contents` wrapper, so an
  accessible name cannot live on it);
- A2UI `weight` → `flex-grow`; validation errors use `<ui-field-error>`; an `obscured` password
  input carries `data-agent-secret`;
- no hard-coded colors or fonts — visuals belong to the upstream elements and host CSS.

The minimal geometry the protocol cannot express comes from `@ui-sdk-a2ui/core`, so all six adapters
share one default and switching frameworks does not change spacing. Every value is a fallback behind
a CSS variable:

| Where | Default | Variable |
| --- | --- | --- |
| `gap` on `Row` / `Column` / `List` | `calc(var(--ui-spacing, .25rem) * 3)` (12px) | `--a2ui-row-gap` / `--a2ui-column-gap` / `--a2ui-list-gap`, then `--a2ui-gap` |
| `Card` padding | `calc(var(--ui-spacing, .25rem) * 4)` | `--a2ui-card-padding` |
| `Card` border / radius | `1px solid var(--ui-border, rgba(0,0,0,.12))` / `var(--ui-radius, .5rem)` | `--a2ui-card-border-{width,style,color}`, `--a2ui-card-border-radius` |
| field error slot | one line of body text | follows `--ui-font-size` / `--ui-line-height` |
| invalid border | number / date / time / password fields get `border-color: var(--ui-destructive)` plus a 20% focus ring, removed once valid | `--a2ui-invalid-border` |
| `Text` `caption` / media description | one size down + `--ui-muted-foreground` | `--a2ui-text-caption-font-size` / `--a2ui-text-caption-color` |
| `Image`'s six `variant`s | icon 24 / avatar 40 round / smallFeature 100 / largeFeature 400 / header 200 on the 4px grid | `--a2ui-image-{icon,avatar,small-feature,large-feature,header}-size` |
| `Video` full width | `display: block` + `width: 100%` | `--a2ui-video-width` |
| `Button` `borderless` | no fill, no border, no padding, text in `--ui-primary` (upstream defines `solid` / `destructive` only, no `ghost`) | `--a2ui-button-borderless-{padding,border-width,background,color}` |
| `ChoicePicker` `chips` | base `ToggleGroup` + wrapping + gaps | `--a2ui-choicepicker-gap` / `--a2ui-choicepicker-chip-border-radius` |

The error slot is always present and toggled through `visibility`, not `hidden` (`display: none`
would collapse the height), so a `@checks` message never reflows the field. `Divider` / `Slider`
keep the minimum geometry that makes them operable.

`Tabs` selection and `Modal` open state are **local view state**: the protocol has no field for
either, so neither is written back to the data model. This version does not restore a default tab
nor reopen an already closed `Modal`.

## Reactivity model

Each node subscribes once to its own `node.props` (Preact signals). When the node's props or a
bound data model value changes, only that node's DOM update function reruns; siblings and parents do
not re-render, and there is no virtual-DOM diff over the whole surface.

```text
A2uiSurface (div[data-a2ui-surface])
└── ComponentHost (root node)
    └── NodeRuntime ── effect(node.props)
        ├── the component's DOM
        └── ChildList (reuses children by instanceId/type/state)
```

The child list compares one level of structure only: if `instanceId`, type and state are unchanged,
the existing DOM and subscriptions are kept; a node is rebuilt only when it actually changed. `Tabs`
unmounts the content of non-active panels (same as the React version's default `keepMounted: false`),
so a `Video` on a hidden tab stops loading.

## Custom components

A registry `component` is a function that **synchronously creates and returns an existing DOM
element**:

```ts
import { createA2ui, defineA2uiComponent } from "@ui-sdk-a2ui/web"
import type { A2uiComponentContext } from "@ui-sdk-a2ui/web"

function A2uiBadge(ctx: A2uiComponentContext): Element {
  const element = document.createElement("span")
  element.style.display = "inline-flex"

  ctx.watch((view) => {
    // reruns on every prop change; touches only this small piece of DOM
    for (const [name, value] of Object.entries(view.attrs)) element.setAttribute(name, value)
    element.textContent = String(view.values.text ?? "")
    element.style.flexGrow = view.weightStyle?.flexGrow ? String(view.weightStyle.flexGrow) : ""
  })

  return element
}

const a2ui = createA2ui({
  components: [defineA2uiComponent({ name: "Badge", component: A2uiBadge })],
})
```

`ctx` provides:

- `values`: resolved props (bindings already evaluated)
- `attrs` / `dataAttrs` / `ariaAttrs`: pass-through attributes and the two subsets
- `weightStyle`: `weight` → `{ flexGrow }`
- `children()` / `child()`: child nodes; `renderChildren(el)` / `renderChild(el)` render them
- `set("value", next)`: write back to the data model, `false` when the prop is a literal
- `watch(update)`: register a redraw; runs once immediately on registration
- `cleanup(dispose)`: register teardown work, executed in reverse order
- `host`: the host render hooks (`renderText` / `renderMediaFallback`), see the next section

**Renderers must return a stable element**: for an invalid media URL or icon name, hide the element
and mark it with `data-a2ui-invalid-media` / `data-a2ui-invalid-icon` instead of returning a
different node — otherwise `watch()` is bound to the wrong host. A custom component must also be
declared in the catalog, or `createSurface` rejects it as unknown.

## Host render hooks (not protocol)

`Text` carries only `text`, and the three media components have no fallback field, so both switches
are host-level: the agent cannot see them. This package has no framework runtime, so the hooks return
DOM nodes or strings:

```ts
const a2ui = createA2ui({
  renderText: (text) => {
    const div = document.createElement("div")
    div.className = "prose"
    div.innerHTML = marked.parse(text) // sanitising is the host's job
    return div
  },
  renderMediaFallback: (state) => {
    const div = document.createElement("div")
    div.className = "media-placeholder"
    div.dataset.status = state.status
    div.textContent = state.description ?? state.variant
    return div
  },
})
```

`state` is `{ status: "loading" | "error", variant, description?, node }`, produced by core's
`mediaFallbackStateOf()` so all six adapters dispatch the same payload. Rules:

- the native `<img>` / `<video>` / `<audio>` stays in the DOM (only `hidden`), otherwise
  `load` / `loadedmetadata` / `error` never arrive; the returned node is mounted into the same
  container and reused across state changes keyed by `status + variant + description`;
- with a fallback configured, the loading state renders it too, so no empty native element flashes;
- returning `null` means the handle is not taken; `renderText` returning an empty string hides the text;
- no built-in Markdown, and `description` is never turned into an initial-letter placeholder.

Custom components can reuse the same hooks through `ctx.host.renderText?.(...)`.

## Relationship to the official `universal/host`

`@a2ui/web_core@0.18.0` added the Lit-free `@a2ui/web_core/universal/host` entry point, exporting
`A2uiWebComponentElement`, `registerUniversalElement`, `bindHostAccessibility` and
`getMarkdownRenderer` / `setMarkdownRenderer`. It is the official contract for non-Lit hosts, and
this package **deliberately does not adopt it**:

- `bindHostAccessibility` takes an official `A2uiWebComponentElement` (`HTMLElement` + `context`),
  while our elements take a core `ComponentNode`. Adopting it would wrap the official element model
  in between, and accessibility would still be mapped again under our own property names — no gain,
  one more layer.
- Accessibility here is "catalog declaration + one pass of `ariaAttributesOf()`": `label` /
  `description` / `live` / `hidden` → `aria-*`, the same implementation in `a2ui-core` shared by all
  six adapters. Switching to the official helper would make Web Components the only exception and
  break cross-framework parity.
- Markdown stays out of the bundle as well: `renderText` belongs to the host. A host that wants the
  official global renderer can call `getMarkdownRenderer()` inside the hook.

This is a case of **the official API existing and us choosing not to use it**, not a gap. If upstream
widens `bindHostAccessibility` to any `HTMLElement`, it is worth revisiting.

## Relationship to the React package

| React | This package |
| --- | --- |
| `<a2ui.Provider>` | Not needed; the renderer is a plain object |
| `<A2uiSurface surfaceId>` | `a2ui.mount(id, el)` / `a2ui.createSurface(id)` / `<a2ui-surface surface-id>` |
| `useA2uiNode(node)` | `ctx` (`A2uiComponentContext`) |
| `useA2uiContext()` | Hold `a2ui.store` / `a2ui.registry` directly |
| `useA2uiDepth()` | `ctx.depth` |

The React-only hooks and context are replaced in `index.ts` by DOM equivalents, so the export
surface is **not identical**:

| Removed React export | Counterpart here |
| --- | --- |
| `useA2uiNode` / `A2uiNodeView` | `NodeRuntime` (implements `A2uiComponentContext`) |
| `useSurfaceRoot` | `A2uiSurface` (class) / `a2ui.createSurface(id)` |
| `useA2uiContext` / `useA2uiDepth` / `A2uiContext` / `A2uiContextValue` | Use `a2ui.store` / `a2ui.registry` directly; depth is `ctx.depth` |
| `A2uiNodeProps` (type) | `A2uiComponentContext` / `A2uiComponentRenderer` / `A2uiStyle` |
| `A2uiSurfaceProps` (type) | `A2uiSurfaceOptions` / `A2uiSurfaceHostElement` |

Added: `A2uiSurfaceElement`, `defineA2uiSurfaceElement(tag, renderer?)`, `ComponentHost` and the
host-side types `A2uiRenderer` / `CreateA2uiOptions`. Protocol, catalog, icon, media and validation
re-exports from core match the React package item for item.

## Bidirectional RPC

`onOutbound` receives normalized objects; `toWireMessage()` turns them into A2UI 1.0 envelopes:

| `type` | When | Wire envelope |
| --- | --- | --- |
| `action` | a control dispatched an event action | `{ version: "1.0", action }` |
| `callAgentFunction` | a locally unimplemented function was called | `{ version: "1.0", callAgentFunction: {…} }` |
| `rendererFunctionResponse` | receipt after the renderer ran a `callRendererFunction` request | `{ version: "1.0", rendererFunctionResponse }` |
| `error` | a protocol error to report to the agent (validation, unknown component, …) | `{ version: "1.0", error }` |

A `callAgentFunction` button stays pending until the agent answers with `agentFunctionResponse`;
business results come back through `updateDataModel`. `callRendererFunction` needs
`processAsync()` to await completion, and the local function must declare
`allowedCallers: "rendererOrAgent"`. With no `onOutbound` and no subscriber, a remote call fails
immediately with `NO_OUTBOUND` instead of spinning for 30 seconds.

## Styling and safety

This package **injects no CSS** and does not depend on Tailwind. Layout uses minimal inline flex
styles to keep the structure correct; everything else is up to host styles targeting
`[data-a2ui-surface]` / `[data-a2ui-component="…"]`. A2UI 1.0 dropped `theme`, which was always the
renderer's job.

- Media URLs go through a scheme allowlist: `http:` / `https:` / `data:image|video|audio` and
  relative paths; `javascript:` / `data:text/html` never become attributes;
- a component must be declared both in the catalog and in the registry;
- `@checks` is evaluated in JavaScript by web_core and wired to the `invalid` property of
  `<ui-field>` plus `<ui-field-error>`, after `revealOf(validation, touched, value)` from core:
  nothing is shown while valid, nor until the user has written to the field (`touched`, set inside
  `set()`) or the agent prefilled content. An agent-prefilled value that fails checks still shows
  immediately;
- `@accessibility.label` lands on the real control or on the `role="dialog"` container.

Three tiers — `--a2ui-{row,column,list}-gap` → `--a2ui-gap` → 4px grid × 3 — set any of them:

```css
:root {
  --a2ui-row-gap: 0.75rem;             /* fields side by side */
  --a2ui-column-gap: 1.25rem;          /* stacked form field groups */
  --a2ui-list-gap: 0.25rem;            /* list items */
}

/* a button-only action row wants a tighter gap */
[data-a2ui-component="Row"]:has(> [data-a2ui-component="Button"]) { --a2ui-row-gap: 0.5rem; }

/* one surface / only inside cards */
[data-surface-id="checkout"] { --a2ui-column-gap: 1rem; }
[data-a2ui-component="Card"] > [data-a2ui-component="Column"] { --a2ui-column-gap: 0.75rem; }

/* turn it off and use sibling margins */
:root { --a2ui-gap: 0; }
[data-a2ui-component="Column"] > * + * { margin-top: 1rem; }
```

`Button` `default` / `primary` stays entirely with the component (`primary` → `data-variant="solid"`), and
chip colour and pressed state belong to `ToggleGroup` / `Toggle`; the renderer only fills the tiers the
component genuinely lacks. That is why `borderless` cannot be changed through `web.css` (there is no
`ghost`) and only `--a2ui-button-borderless-*` works. `Card`'s `padding` is inline, so
`[data-a2ui-component="Card"] { padding: 18px }` **does not apply** — use `--a2ui-card-padding`. Borders
are always written as the `border-width` longhand: with a `var()` inside the shorthand, Chromium drops the
whole inline style attribute.

**Variables only**: the gap is an inline style, so `[data-a2ui-component="Row"] { gap: … }` cannot win.
Change the scale with `--ui-spacing` (the 4px grid base — also used inside ui-sdk widgets); fold fixed
compositions (icon + text, button group, form section) into your own components instead. Full recipe
list: the `@ui-sdk-a2ui-core` README, "Minimal geometry defaults".

## Limitations

- **Browser / DOM only.** The package entry registers custom elements, so importing it in Node
  touches `HTMLElement` / `customElements`; for SSR emit placeholder HTML and `mount()` in the
  browser.
- `jsdom` differs from a real browser: `attachInternals` form methods, `CSS.escape` /
  `CSS.supports` and Web Animations are missing and need test-side patches (this package's
  `src/test-setup.ts` is exactly that).
- Closing an open `Modal` programmatically and restoring a `Tabs` default page are known, deferred
  items.
- A tag can be registered only once; during hot reload unmount the old surface first or use
  another tag.

## Development

```bash
pnpm --filter @ui-sdk-a2ui/web test
pnpm --filter @ui-sdk-a2ui/web typecheck
pnpm --filter @ui-sdk-a2ui/web build   # dist: single-file ESM + .d.ts
```

`apps/a2ui-web-demo` in the repo is a plain TS + Vite playground (four surfaces, form write-back,
bidirectional RPC, action / outbound logs, agent bridge); start it with
`pnpm --filter @ui-sdk-example/a2ui-web-demo dev`.

Value coercion (`inputs.ts`), flex layout (`layout.ts`) and Tabs expansion (`tabs.ts`) already live in
`@ui-sdk-a2ui/core`; this package keeps only a thin `src/inputs.ts` mapping core's kebab-case props
onto custom-element attribute names.
