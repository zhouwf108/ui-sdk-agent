# @ui-sdk-agent/driver

[简体中文](https://github.com/zhouwf108/ui-sdk-agent/blob/main/packages/agent-driver/README.md) · English

> A framework-agnostic driver layer for the `@ui-sdk/core` page agent: policy and confirmation, task scope, `wait`, visible feedback, and the **protocol** side of the bridge and MCP.
>
> It is not a model, and not an agent framework. It renders nothing, and it serves nothing — how the bridge and MCP listen, authenticate, and where they run is the host backend's decision.

`@ui-sdk/core` answers "what is on the page, and how to change it": `snapshot` / `query` / `act` from `createAgent`, the change stream, and the `data-agent-confirm` / `data-agent-hidden` / `data-agent-secret` attributes. This package handles what happens before and after a change:

- whether a step is allowed (`policy` / `presence` / `confirm` / `allow`)
- whether several `act` calls belong to one user request (`task`)
- waiting for an async result instead of polling with `setTimeout` (`wait`)
- how a person sees what the agent is doing (`highlight` / `affordances`)
- how outside callers get in (`bridge` / MCP / WebMCP)

Frameworks only exist on the host side: the package knows the DOM and core, nothing else.

Agent-facing entry points: `docs/llms.txt` (entry table, hard rules, common mistakes) and `docs/agents.md` (wiring an agent into a page, plus a checklist).

## See it run

Both clips are the Zhima client driving a real page through MCP with this package: `page_task` wraps a cross-page flow, `page_act` performs each step, the target component is highlighted first, and the viewport edge breathes. When a step needs a person, the edge switches to a waiting color until someone presses "Allow".

> The clips use the Zhima client, but the package is agent-agnostic: any MCP-capable client — a coding agent in an IDE, an in-house tool, a plain script — gets the same tool surface and the same `policy → presence → confirm` path, and a confirming step still needs a person.

**Create a role, then bind a new user to it** (two pages, two confirmations):

![The Zhima client creating a role and binding a user to it through MCP](https://cdn.jsdelivr.net/gh/zhouwf108/ui-sdk-agent@cec477e/snapshots/demo-add-role-user.webp)

**Filter by role ten times, two seconds apart** (real time, about 24 seconds):

![The Zhima client running ten role filters through MCP](https://cdn.jsdelivr.net/gh/zhouwf108/ui-sdk-agent@cec477e/snapshots/demo-filter-roles.webp)

## Install

```sh
pnpm add @ui-sdk-agent/driver @ui-sdk/core
# npm i @ui-sdk-agent/driver @ui-sdk/core
# yarn add @ui-sdk-agent/driver @ui-sdk/core
```

`@ui-sdk/core` is a peer dependency (`>=0.1.0-beta.25 <0.2`) and comes along with the install. The page side needs only core and the DOM — no Vue or React.

Page-side entries (`.`, `./affordances`, `./highlight`, `./confirm`, `./webmcp`, `./gateway`, `./remote`, `./bridge`) ship as source and are compiled by the host bundler. `./mcp` is the protocol layer for a Node backend and points at prebuilt output; build once before using it:

```sh
pnpm --filter @ui-sdk-agent/driver build   # esbuild → dist/node/mcp.mjs
```

**No server ships in this package.** `docs/protocol.md` is the wire spec for the bridge and MCP; this repo's [`scripts/server.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/server.mjs) (bridge, plus optional HTTP MCP) and [`scripts/mcp-stdio.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/mcp-stdio.mjs) (stdio) are one reference implementation. A non-Node backend implements the same frames from the spec.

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
outcome.decisions   // the allow log: verdict / by / durationMs (expect adds none)
outcome.runId
outcome.hint        // reminder when two act calls ran without a task

const off = driver.agent.subscribe((change) => {
  console.log(change.source, change.ref, change.key)   // only "agent" means the agent changed it
})
driver.subscribe((state) => console.log(state.phase))  // idle | busy | waiting | disposed
driver.dispose()
```

Without `confirm`, a step that needs a person fails with `needs-person` and no dialog appears.

### `act` checks its own result

The result of `act` already says whether each step landed, so there is no need to read the page before every step:

- `expect` checks and changes nothing, which makes it a guard before a save: `{ ref: "Jane Doe", action: "expect", args: ["Admin"] }`. It is read-only and never asks for confirmation.
- A target that already holds the value passes and says so — that is not an error.
- Ambiguity such as one item's value being another item's label comes back in `steps[].warning`, and is appended to `error.message` when the step fails; either way it reaches the model with the `page_act` result over MCP.

`decisions` is an **allow log** (who let a step through, and how long it took), not an index into `steps`: `expect` never goes through `allow`, and a step that opens a list before setting an item adds a second entry for the same step.

Use `snapshot` / `query` when "what is on the page now" is itself the question, and keep `wait` for real async work: a dialog appearing, a skeleton disappearing, a save writing back.

## Policy and confirmation

Every step that changes the page takes the same path; in-page, bridge, MCP and WebMCP cannot skip it (the read-only `expect` is the exception — it never reaches `allow`):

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

Both are just **protocols**: the page-side client and the tool surface live here; listening, authentication and process lifetime belong to the host backend. Frames, page selection and error codes are in [`docs/protocol.md`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/packages/agent-driver/docs/protocol.md).

### Bridge: external processes ↔ page

Page side (in the package):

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

Three things the host has to do:

1. accept the WebSocket at `/__agent`, assign each page an id, and remember `url` / `title` from the `ready` frame;
2. resolve `target`: exact id → URL / title substring → the most recent page;
3. pair calls and replies by `id`, with a per-call timeout longer than the confirmation limit.

`GET /agent/status` and `POST /agent` are extra convenience routes from the reference implementation, not part of the wire protocol — an in-process host can call a `PageGateway` directly and skip the HTTP hop.

### MCP

The package provides the protocol layer only:

```ts
import { createMcpServer } from "@ui-sdk-agent/driver/mcp"

const server = createMcpServer({
  resolvePage: (request) => pages.forSession(request.sessionId),
  authenticate: (request) => idp.verify(request.token),   // actor or null
  authorize: (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => auditLog.append(entry),
})

const answer = await server.handle(message, { transport: "stdio", token })
// notifications return null; everything else returns one JSON-RPC response
```

Transport belongs to the backend: stdio is one JSON-RPC message per line; HTTP is MCP's Streamable HTTP (`Mcp-Session-Id`, SSE, status codes). Either way it only has to turn a request into `McpAuthRequest` and write `handle()`'s result back.

Six default tools: `page_snapshot`, `page_query`, `page_act`, `page_observe`, `page_task`, `page_wait`. The first item in the `instructions` returned by `initialize` is when to call `page_task` first — the one place a model reads a whole paragraph.

Reference implementations live in the repo: [`scripts/server.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/server.mjs) (the bridge; with `--mcp` it also serves `POST /mcp` on the same port) and [`scripts/mcp-stdio.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/mcp-stdio.mjs) (stdio, for a bridge started without `--mcp`). Once running, connect by address:

| Address | Purpose |
| --- | --- |
| `ws://127.0.0.1:5174/__agent` | a page attaches (`attachBridge`) |
| `http://127.0.0.1:5174/agent` | `GET /agent/status`, `POST /agent` (`connectRemotePage`) |
| `http://127.0.0.1:5174/mcp` | MCP over HTTP; point an `type: "http"` client here |

The client side:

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

Reaching a page from another process also works through `connectRemotePage({ url, token, target, timeoutMs })`, which wraps the bridge's HTTP face as the same `PageGateway`.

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
| `./mcp` | MCP protocol layer (`createMcpServer` / six tools / `handle`), no transport |
