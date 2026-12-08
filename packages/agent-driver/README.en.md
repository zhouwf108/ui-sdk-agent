# @ui-sdk-agent/driver

[简体中文](./README.md) · English

> A framework-agnostic driver layer for the `@ui-sdk/core` page agent: policy and confirmation, task scope, `wait`, visible feedback, and bridge / MCP transports.
>
> It is not a model, and not an agent framework. It renders nothing.

`@ui-sdk/core` answers "what is on the page, and how to change it": `snapshot` / `query` / `act` from `createAgent`, the change stream, and the `data-agent-confirm` / `data-agent-hidden` / `data-agent-secret` attributes. This package handles what happens before and after a change:

- whether a step is allowed (`policy` / `presence` / `confirm` / `allow`)
- whether several `act` calls belong to one user request (`task`)
- waiting for an async result instead of polling with `setTimeout` (`wait`)
- how a person sees what the agent is doing (`highlight` / `affordances`)
- how outside callers get in (`bridge` / MCP / WebMCP)

Frameworks only exist on the host side: the package knows the DOM and core, nothing else.

## See it run

Both clips are Zhima driving a real page through MCP with this package: `page_task` wraps a cross-page flow, `page_act` performs each step, the target component is highlighted first, and the viewport edge breathes. When a step needs a person, the edge switches to a waiting color until someone presses "Allow".

**Create a role, then bind a new user to it** (two pages, two confirmations):

![Zhima creating a role and binding a user to it through MCP](./docs/demo-add-role-user.webp)

**Filter by role ten times, two seconds apart** (real time, about 24 seconds):

![Zhima running ten role filters through MCP](./docs/demo-filter-roles.webp)

## Install

```sh
pnpm add @ui-sdk-agent/driver @ui-sdk/core
# npm i @ui-sdk-agent/driver @ui-sdk/core
# yarn add @ui-sdk-agent/driver @ui-sdk/core
```

`@ui-sdk/core` is a peer dependency (`>=0.1.0-beta.24 <0.2`) and comes along with the install. The page side needs only core and the DOM — no Vue or React.

`ws` is needed only for the Node-side `/bridge/server` (optional peer):

```sh
pnpm add ws
```

Page-side entries (`.`, `./affordances`, `./highlight`, `./confirm`, `./webmcp`, `./gateway`, `./remote`, `./bridge`) ship as source and are compiled by the host bundler. Node-side entries (`./bridge/server`, `./mcp`, `./mcp/http`) point at prebuilt output; build once before running them with Node:

```sh
pnpm --filter @ui-sdk-agent/driver build   # esbuild → dist/node/*.mjs
```

## Minimal usage

```ts
import { createDriver } from "@ui-sdk-agent/driver"

const driver = createDriver({
  // steps carrying data-agent-confirm need a person; everything else passes
  policy: (step) => (step.confirm ? "confirm" : "allow"),
  // fail fast when nobody can answer, instead of waiting out five minutes
  presence: () => !document.hidden,
  // the host renders the dialog; the package only awaits a Promise<boolean>
  confirm: (request) => askPerson(request.sentence, request.signal),
})

driver.agent.snapshot()                     // sync: what is on the page
await driver.agent.query({ text: "Name" })  // find components by label or list item
const outcome = await driver.agent.act({
  steps: [{ ref: "Role filter", action: "setValue", args: ["Editor"] }],
})

outcome.ok          // did the whole call succeed
outcome.decisions   // per-step verdicts: verdict / by / durationMs
outcome.runId
outcome.hint        // reminder when two act calls ran without a task

const off = driver.agent.subscribe((change) => {
  console.log(change.source, change.ref, change.key)   // only "agent" means the agent changed it
})
driver.subscribe((state) => console.log(state.phase))  // idle | busy | waiting | disposed
driver.dispose()
```

Without `confirm`, a step that needs a person fails with `needs-person` and no dialog appears.

## Policy and confirmation

Every step takes the same path; in-page, bridge, MCP and WebMCP cannot skip it:

1. `onStep` (optional observer; thrown errors are swallowed)
2. `policy` → `allow` (core's escape hatch) → `deny` fails the call as `denied`
3. when confirmation is needed, a false `presence()` → `needs-person`, and `confirm` is not called
4. `confirm()` → `true` lets the step through; `false` / abort / timeout → `refused` or `timeout`

`policy` is either a function or `{ classify }`; it returns `"allow" | "confirm" | "deny"` or `{ verdict, reason }`:

```ts
createDriver({
  policy: (step, context) => {
    // context: { source, task, present, marked }
    if (context.source !== "embedded") return "confirm"
    return step.confirm ? "confirm" : "allow"
  },
  allow: async (step) => {
    // core's hook, runs after policy; returning false counts as a refusal
    console.log("about to run", step.component, step.action)
    return true
  },
})
```

`onStep(step, { source, taskId, index })` is read-only, for logging or telemetry; `index` starts at 1.

The second `act` argument sets the source; it defaults to `embedded`:

```ts
await driver.agent.act({ steps }, { source: "custom" })   // bridge: bridge, MCP: mcp, WebMCP: custom
```

### Who sent it: `humanScope`

Commands typed by a person in a panel should not ask again; outside callers must. The only difference is "this call came from a person":

```ts
import { createDriver, createHumanScope } from "@ui-sdk-agent/driver"

const human = createHumanScope()
const driver = createDriver({
  policy: (step) => (step.confirm && !human.active ? "confirm" : "allow"),
})

// inside a panel button
await human.run(() => driver.agent.act({ steps }))
```

It counts instead of using a boolean: another caller may nest during an `act`, and both thrown errors and rejected promises bring the count back down.

### Confirmation queue

`@ui-sdk-agent/driver/confirm` handles single-flight, abort, cleanup on unmount, and fail-closed readiness. The host only renders `pending`:

```ts
import { createConfirmBroker } from "@ui-sdk-agent/driver/confirm"

const broker = createConfirmBroker<{ sentence: string }>()
broker.subscribe((pending) => { pendingState.value = pending })  // null means nothing is waiting
broker.setReady(true)                                           // after the dialog mounts
const ok = await broker.ask({ sentence: "Delete this one?" }, signal)

createDriver({
  presence: () => broker.ready,
  confirm: (request) => broker.ask({ sentence: request.sentence }, request.signal),
})
```

With `presence: () => broker.ready`, an unmounted dialog fails as `needs-person`; if you only forward `ask`'s `false`, the driver sees `refused`.

## Tasks

One `act()` is a run with a clear start and end. `task` is the outer scope: it can wrap several `act` calls, page changes, dialogs, and waiting for a person:

```ts
const task = driver.task.begin("Add a role and bind a user")
await driver.agent.act({ steps: [...] })
driver.task.end()                 // throws invalid when no task is open

await driver.task.run("Add a role and bind a user", async (scope) => {
  await scope.act({ steps: [...] })   // attached to this task automatically
  scope.attention("waiting for the role name")    // switches the visuals to waiting, keeps the task open
})
```

- `begin(label?)` returns `{ id, label, ageMs, acts }`; `status()` returns `{ open, label, depth, ageMs }`.
- Tasks nest; 120 seconds without action ends one automatically, so a caller that forgets `end` does not leave it open.
- Two `act` calls less than 30 seconds apart without a task: the second result carries `hint`, because the agent cannot see the light on the page and that fact has to come back in the result.

## wait

```ts
const hit = await driver.wait({ kind: "appear", ref: "New user" })
hit.matched?.ref

await driver.wait({ kind: "value", ref: "Email", equals: "a@b.co" }, { timeoutMs: 3000 })
await driver.wait({ kind: "quiet", ms: 200 })
```

Seven conditions: `appear` / `disappear` / `value` / `text` / `action` / `change` / `quiet`. Options: `timeoutMs` (default 5000), `intervalMs` (default 100), `signal`. A timeout throws `DriverError` (`code: "timeout"`) instead of returning `false`; an abort via `signal` throws `refused`.

## Visuals

### highlight: this is where it will act

```ts
import { createHighlight } from "@ui-sdk-agent/driver/highlight"

const highlight = createHighlight({
  // the package knows nothing about Vue/React: ref → element comes from the host
  resolve: (target) => document.querySelector(`[data-agent-ref="${target.ref}"]`),
})

const driver = createDriver({
  allow: async (step) => {
    await highlight.mark(step)   // waits one painted frame plus dwell (180ms by default)
    return true
  },
})

highlight.follow(driver.agent)   // fades out once a source === "agent" change lands
```

- Draws only an `outline` and a `position: fixed` badge; it never joins layout.
- `mark()` returns whether the target was found and lit; `markElement(el, text?)` needs no resolver; `settle(ref?)` / `clear()` close it out.
- The badge uses `popover="manual"` and listens for `toggle` to re-enter the top layer, so dialog backdrops cannot cover it.
- Options: `enabled`, `tone`, `text` (`{verb}` / `{label}` / `{component}` / `{action}`), `verbs`, `dwellMs`, `watchdogMs` (3000 by default), `fadeMs`, `scrollIntoView`.
- `watchdogMs` covers steps that change nothing; call `clear()` on route changes. `update()` / `setEnabled()` / `raise()` / `destroy()` work at runtime.

### affordances: this page is being operated by an agent

```ts
import { createAffordances } from "@ui-sdk-agent/driver/affordances"

const frames = createAffordances({
  badge: { busy: "an agent is operating this page" },
  watchTopLayer: true,
})
frames.follow(driver)
```

- A breathing viewport outline plus a badge; `pointer-events: none` and `aria-hidden`, so it blocks no clicks and stays out of the accessibility tree.
- In the top layer: `watchTopLayer` (default `true`) listens to `toggle` / `beforetoggle` and `<dialog open>`, and raises itself whenever a new layer appears; turn it off when the host manages layer order itself.
- While a person is confirming, it stays on, switches to `waitingTone` (amber by default) and shows "waiting for you".
- `minOnMs` defaults to 1500, `idleMs` to 1000; an idle timer never puts the light out while a task or a run is still going.
- `update()` / `setEnabled()` / `mount()` / `unmount()` / `raise()`; `follow()` returns an unsubscribe function.

## WebMCP

```ts
import { registerWebMcpTools } from "@ui-sdk-agent/driver/webmcp"

const dispose = registerWebMcpTools(driver.agent, {
  onError: (error, tool) => console.warn(tool, error),
})
```

- Registers only when the host has `document.modelContext` (experimental); otherwise it is a no-op. Tests can inject a fake host through `context`.
- The tool list comes from core's `agentTools`, but `execute` goes through the driver, so policy, confirmation and task scope match the bridge and MCP.
- Annotations: `snapshot` is read-only, `act` has side effects, and all three carry untrusted content.
- Failures return in the shape a failed call has (`act` → `{ ok: false, error }`) instead of throwing into the browser; one rejected tool does not stop the rest.
- `dispose()` or an aborted `signal` aborts the signal handed to the host.

## Bridge and MCP

### Bridge: external processes ↔ page

Page side:

```ts
import { attachBridge } from "@ui-sdk-agent/driver/bridge"

const client = attachBridge(driver, {
  url: "ws://127.0.0.1:5174/__agent",
  token: "…",                                     // optional, appended to the query string
  methods: ["snapshot", "query", "act", "wait"],   // optional, all by default
  announce: () => ({ url: location.href, title: document.title }),  // re-announce after SPA route changes
})
client.announce()
client.dispose()
```

Node side:

```ts
import { createBridgeServer } from "@ui-sdk-agent/driver/bridge/server"

const server = createBridgeServer({
  host: "127.0.0.1",
  port: 5174,
  origins: [],              // empty array = no check, loopback only
  token: process.env.AGENT_TOKEN,
})
await server.listen()
server.status.pages        // [{ id, url, title, connectedAt, state? }]
await server.close()
```

- `host` / `port` / `origins` are required; the package reads no environment variables and writes no default address — that belongs to the launcher.
- Binding a non-loopback address without `authenticate` throws at construction; `Origin` is checked on the WS handshake and on HTTP.
- Methods: `snapshot` / `query` / `act` / `observe` / `task` / `wait` / `state`; pick a page with `target` (page id, or a URL / title fragment).
- HTTP is `GET /agent/status` and `POST /agent`; with a token, send `Authorization: Bearer <token>`.

```sh
curl -s localhost:5174/agent/status
curl -s -X POST localhost:5174/agent -H 'Content-Type: application/json' \
  -d '{"method":"snapshot"}'
```

### MCP

```ts
import { createMcpServer, runStdioServer } from "@ui-sdk-agent/driver/mcp"
import { createMcpHttpHandler, runHttpMcpServer } from "@ui-sdk-agent/driver/mcp/http"

const server = createMcpServer({
  resolvePage: (request) => pages.forSession(request.sessionId),
  authenticate: (request) => idp.verify(request.token),   // actor or null
  authorize: (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => auditLog.append(entry),
})
await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" })

// local reference setup: stdio + loopback bridge; address and token come from the caller
runStdioServer({ bridgeUrl: "http://127.0.0.1:5174/agent", token: process.env.AGENT_TOKEN })

// same protocol over Streamable HTTP, mounted on the bridge: one port serves pages and MCP
const bridge = createBridgeServer({
  host: "127.0.0.1",
  port: 5174,
  origins: ["http://localhost:5173"],
  routes: [
    {
      path: "/mcp",
      handle: createMcpHttpHandler({
        resolvePage: () => bridge.page(),   // in-process page, no extra HTTP hop
        authenticate: (request) =>
          request.token === process.env.MCP_TOKEN ? { id: "mcp-client" } : null,
      }).handle,
    },
  ],
})

// or give it a port of its own: same protocol, one more process
runHttpMcpServer({ host: "127.0.0.1", port: 5175, bridgeUrl: "http://127.0.0.1:5174/agent" })
```

Six default tools: `page_snapshot`, `page_query`, `page_act`, `page_observe`, `page_task`, `page_wait`. The first item in the `instructions` returned by `initialize` is when to call `page_task` first — the one place a model reads a whole paragraph.

How the HTTP transport behaves:

- Only `POST {path}`. `GET` and `DELETE` get 405 (stateless mode has no server-initiated stream); `OPTIONS` answers the CORS preflight.
- `initialize` returns `Mcp-Session-Id`; send it on later requests. An unknown session gets 404. `resolvePage` sees the same value as `request.sessionId`, so one session can map to one page.
- An `Accept` containing `text/event-stream` gets a single SSE response (`event: message` + `data`); otherwise JSON. Notifications (no `id`) get 202 with an empty body.
- A body above `maxBodyBytes` (1 MB by default) gets 413, a non-JSON `Content-Type` gets 415, and batch arrays are rejected.
- `createHttpMcpServer` refuses a non-loopback host without `authenticate`; `createMcpHttpHandler` never listens, so auth belongs to the server that mounts it. Both check `origins` and echo `access-control-allow-origin`.
- Mounted on the bridge, `/mcp` and `/agent` share one port and one page registry: `routes` match a path exactly and the bridge steps aside afterwards; `bridge.page(target)` wraps a page as a `PageGateway`, with `target` defaulting to the most recent page.
- One process drives one page. For several pages, start two instances with different `target`, or pick a page per `request.sessionId` inside `resolvePage`.

The client side only needs a URL:

```json
{
  "mcpServers": {
    "ui-sdk": {
      "type": "http",
      "url": "http://127.0.0.1:5174/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

Reaching a page from another process also works through `connectRemotePage({ url, token, target, timeoutMs })`, which wraps the bridge as the same `PageGateway`.

## Errors and state

```ts
import { isDriverError } from "@ui-sdk-agent/driver"

try {
  await driver.agent.act({ steps })
} catch (error) {
  if (isDriverError(error)) {
    switch (error.code) {
      case "needs-person": /* hand over to a person */ break
      case "refused":      /* the person said no; do not retry the step */ break
      case "timeout":      /* out of time; change strategy or ask */ break
    }
  }
}
```

Error codes: `timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`. Over the bridge they serialize as `{ code, message }`; over MCP `isError` is true and the `code` is written into the returned text.

`driver.state` is the current snapshot; `driver.subscribe(listener)` pushes changes:

```ts
{
  phase: "idle" | "busy" | "waiting" | "disposed",
  task: TaskInfo | null,
  depth: number,
  run: RunInfo | null,
  waiting: ConfirmRequest | null,
  revision: number,
}
```

## Entry points

| Entry | Contents |
| --- | --- |
| `.` | `createDriver` / `createHumanScope` / `DriverError` / `isDriverError` / all types |
| `./contract` | types only (`src/types.ts`), no implementation |
| `./affordances` | viewport outline + badge |
| `./highlight` | per-component highlight + badge |
| `./webmcp` | tool registration for the browser's built-in agent |
| `./confirm` | confirmation queue (UI stays with the host) |
| `./gateway` | in-page driver → `PageGateway` (with a 200-entry change ring log) |
| `./remote` | `PageGateway` → HTTP |
| `./bridge` | browser-side WS client |
| `./bridge/server` | Node-side bridge (`ws` + loopback / Origin / token / multi-page) |
| `./mcp` | MCP mechanics + stdio entry |
| `./mcp/http` | MCP over Streamable HTTP (`POST /mcp`, sessions, SSE, Bearer) |
