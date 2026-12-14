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
`Field` + `FieldError` as `isValid` / `validationErrors`.

## Styling

No CSS injected, no Tailwind required. Minimal inline flex for layout; style through
`[data-a2ui-component]` / `[data-a2ui-surface]`, or import `@ui-sdk/core/web.css`. `Divider` and
`Slider` carry minimal inline geometry because their upstream parts are headless.

## Gaps

No protocol field for Tabs default tab or closing an open Modal; `renderText` is reserved but `Text`
still renders plain text; capability negotiation and inline catalogs are not implemented.
