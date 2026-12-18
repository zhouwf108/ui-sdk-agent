# @ui-sdk-a2ui/angular

> Community package, not published by `@ui-sdk` (vercel-labs/ui).

[简体中文](./README.md) · **English**

Renders agent-authored **A2UI 1.0** declarative JSON into [`@ui-sdk/angular`](https://ui-sdk.dev) parts.
Siblings: [`@ui-sdk-a2ui/react`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-react#readme),
[`@ui-sdk-a2ui/vue`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-vue#readme),
[`@ui-sdk-a2ui/svelte`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-svelte#readme),
[`@ui-sdk-a2ui/solid`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-solid#readme) — same protocol layer.

Rendering only: generation belongs to `@a2ui/agent`, parts to `@ui-sdk/angular`, transport to the host.

Every interactive control is a ui-sdk part, so it shows up in `createAgent().snapshot()` and stays
operable by the page agent. The agent bridge registers **primitive instances**, not DOM nodes:
`Button`, `TextField`, `CheckBox`, `ChoicePicker`, `Slider`, `DateTimeInput`, `Tabs` and an open
`Modal` are reachable; `Text` / `Image` / `Icon` / `Video` / `AudioPlayer` / `Divider` and the layout
containers are not (they expose no action).

## Install

```bash
pnpm add @ui-sdk-a2ui/angular @ui-sdk/angular @ui-sdk/core @angular/core
```

Peers: `@ui-sdk/angular`, `@ui-sdk/core`, `@angular/core` (>= 22), plus `@angular/platform-browser`
when you use `mount()` outside an Angular app.

The compact integration guide for LLMs / agents (API table, RPC rules, boundaries) is
[`docs/llms.txt`](./docs/llms.txt), shipped with the package.

## Use

```ts
import { provideZonelessChangeDetection } from "@angular/core"
import { bootstrapApplication } from "@angular/platform-browser"
import { provideA2ui } from "@ui-sdk-a2ui/angular"
import { App } from "./app"

bootstrapApplication(App, {
  providers: [provideA2ui({ onOutbound, onError }), provideZonelessChangeDetection()],
})
```

```ts
@Component({
  selector: "app-root",
  imports: [A2uiSurface],
  template: `<a2ui-surface surfaceId="main" />`,
})
export class App {}
```

Or build the renderer first: `const a2ui = createA2ui({...}); provideA2ui(a2ui)`, then feed it with
`a2ui.process(JSON.parse(event.data))`.

## API

| Export | Purpose |
| --- | --- |
| `provideA2ui(options \| renderer)` | `EnvironmentProviders` that inject `{ store, registry }` |
| `createA2ui(options)` | `{ store, registry, provide, process, processAsync, mount }` |
| `A2uiSurface` | `<a2ui-surface [surfaceId] (action)>`; projected content is the placeholder |
| `ComponentHost` | `<a2ui-node [node]>`; creates real component instances via `ViewContainerRef` |
| `defineA2uiComponent` | Declare a custom catalog component |
| `useA2uiNode(node)` / `useSurfaceRoot(id)` | Signal-based component view; call during field init |
| `uiSdkCatalog` / `UI_SDK_CATALOG_ID` | Catalog shared with the agent side |
| `toWireMessage(message)` | Renderer → agent 1.0 envelope for `onOutbound` payloads |

Host-side reads: `store.readData(surfaceId, path)`, `subscribeSurface`, `subscribeActions`,
`subscribeErrors`, `subscribeOutbound`, `cancelSurfaceCalls`.

## Build notes

- The library ships **AOT-compiled**; consumers need no JIT and no `@angular/compiler` at runtime.
- Dynamic nodes are real components created with `createComponent`, never `innerHTML`.
- `mount()` lazily imports `@angular/platform-browser` to bootstrap a standalone application.
- Works with zoneless and zone.js: the bridge pushes Preact signal changes into Angular signals.

## Mapping notes

`TextField.variant` → `Input` / `Textarea` / `NumberInput` / `PasswordInput` (`value` is always a
string). `CheckBox.value` writes a real boolean. `ChoicePicker.value` writes `["value"]`.
`Slider.steps` are divisions: `step = (max - min) / (steps - 1)`. `DateTimeInput` is one ISO 8601
string; `Tabs` selection and `Modal` open state are view state (the protocol has no field for them).
`Icon.name` is a 59-name enum; an unknown name fails the whole `createSurface`.

## State rules

Every editable value is read from the data model and written back through `set(path, value)`; literal
props have no setter (`set()` returns `false`). `@checks` is evaluated by web_core and reaches
`Field` + `FieldError` as `isValid` / `validationErrors`, but only after
`revealOf(validation, touched, value)`: nothing is shown while valid, nor until the user has written
to the field (`touched`, set inside `set()`) or the agent prefilled content. An agent-prefilled value
that fails checks still shows immediately; submit-time validation is the agent's call.

## Styling

No CSS injected, no Tailwind required. Minimal inline flex for layout; style through
`[data-a2ui-component]` / `[data-a2ui-surface]`, or import `@ui-sdk/core/web.css`.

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

`Divider` and `Slider` keep their own minimum because their upstream parts are headless. The error
slot is always present (an empty line when there is no message), so a `@checks` message never reflows
the field. Inline styles outrank web.css class selectors; override with equal or higher precedence.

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

## Host render hooks (not protocol)

`Text` carries only `text`, and the three media components have no fallback field, so both switches
are host-level: the agent cannot see them. In Angular the hooks return a `TemplateRef`; the template
receives the value through `$implicit` (`let-text` / `let-state`):

```ts
@Component({
  template: `
    <ng-template #md let-text><div class="prose" [innerHTML]="toHtml(text)"></div></ng-template>
    <ng-template #media let-state>
      <div class="media-placeholder" [attr.data-status]="state.status">{{ state.status }}</div>
    </ng-template>
    <a2ui-surface surfaceId="main" />
  `,
})
export class AppComponent {
  @ViewChild("md", { static: true }) md!: TemplateRef<{ $implicit: string }>
  @ViewChild("media", { static: true }) media!: TemplateRef<{ $implicit: A2uiMediaFallbackState }>

  readonly a2ui = createA2ui({
    renderText: () => this.md,
    renderMediaFallback: () => this.media,
  })
}
```

`state` is `{ status: "loading" | "error", variant, description?, node }`, produced by core's
`mediaFallbackStateOf()` so all six adapters dispatch the same payload. Rules:

- the native `<img>` / `<video>` / `<audio>` stays in the tree (only `hidden`), otherwise
  `load` / `loadedmetadata` / `error` never arrive;
- with a fallback configured, the loading state renders it too, so no empty native element flashes;
- returning `null` means the handle is not taken: `renderText` hides that text, `renderMediaFallback`
  falls back to the native element;
- no built-in Markdown, and `description` is never turned into an initial-letter placeholder.

## Gaps

No protocol field for a Tabs default tab or for closing an open Modal. Renderer capability negotiation
(`getRendererCapabilities` / `getRendererDataModel()`), runtime `addCatalog()` and the host render
hooks above are supported; v0.9 / v0.9.1 are not.
