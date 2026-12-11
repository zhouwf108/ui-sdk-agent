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

`0.1.0-beta.1` targets A2UI **1.0**. 0.9 / 0.9.1 are not supported.

Apache-2.0.
