# AGENTS.md

## 仓库结构

pnpm workspace。应用在 `apps/web/`，新包在 `packages/`；`bridge/` 与 `mcp/` 留在根目录——外部连接器按绝对路径引用它们，不要移动。

- 下文凡写 `src/…`、`vite.config.ts`，都指 `apps/web/` 下的同名文件。
- 依赖装在各包自己的 `node_modules`（pnpm 不做提升），读库文档要用 `apps/web/node_modules/…`。
- 分支：`master` 是改造前的单包结构，功能开发在 `develop` 上。

## ui-sdk

This project uses ui-sdk (`@ui-sdk/vue` + `@ui-sdk/core`) on Vue 3.5+.

Before using ui-sdk, follow the `ui-sdk` skill if it is installed, and read `apps/web/node_modules/@ui-sdk/vue/docs/llms.txt`.

To build a new component, also search `apps/web/node_modules/@ui-sdk/vue/docs/core.md` by heading, and read `rendering.md` next to it.

The agent wiring lives in `src/agent/` — the only place in `apps/web` that imports `@ui-sdk-agent/driver`: `driver.ts` (the `createDriver()` factory with policy / confirm / presence / `onStep`, plus `humanScope`, the `elementOf` adapter and both visual layers), `confirm.ts`, `webmcp.ts`, `bridge.ts`, and an `index.ts` barrel. `src/main.ts` only calls `connectPageBridge(driver)` / `registerWebMcpTools(agent)` and exposes `window.agent` / `window.agentTask` in DEV. Page components and the router use the barrel (`@/agent`), never the package directly.

## The driver seam: `src/agent/`

- `index.ts` is the barrel that page code imports (`@/agent`); nothing outside this directory imports `@ui-sdk-agent/driver`.
- `driver.ts` owns the singleton, `humanScope`, `onStep` logging, the policy, and both visual layers (`createAffordances().follow(driver)` + `highlight.follow(driver.agent)` — created outside the factory, bound inside it); `createAppDriver(overrides)` exists so tests get the same policy without sharing the confirm queue.
- `driver.ts` is also the only `elementOf` adapter (`createHighlight({ resolve: target => elementOf(target.ref) })`); `confirm.ts` is a thin Vue binding over `createConfirmBroker()` from `@ui-sdk-agent/driver/confirm` (it exports the broker plus a `shallowRef` mirror for `AgentConfirmHost.vue` — no `askPerson`-style forwards); `webmcp.ts` calls `registerWebMcpTools` from `@ui-sdk-agent/driver/webmcp` and only supplies `onError`; `bridge.ts` reads `VITE_AGENT_BRIDGE_URL` / `VITE_AGENT_BRIDGE_TOKEN`, trims them, and disposes the previous client before attaching.
- WebMCP must not go back to core's `registerTools(agent, { allow })`: it resolves `allow` through a WeakMap keyed by the agent object, and the driver's agent is a wrapper, so every call would become an information-free error. The package registers the same `agentTools` itself and executes through the driver.
- A new entry point (another transport, a command runner, a test harness) extends this directory and exports through the barrel — never call `agent.act` from a component with its own policy.

## Pages the agent can see

Only ui-sdk components reach `snapshot` / `query`; a plain `<a>`, `<table>` or `<div>` doesn't exist for the agent.

- Navigation uses ui-sdk `Button` + `router.push`, not `RouterLink` — an `<a>` never shows up in the snapshot.
- Static reference tables use the `data-table` primitive (`src/lib/data-table.ts`) with a `:rows` list; interactive rows use `user-grid`.
- Row-level CRUD entries are ui-sdk `Button`s with an `aria-label` (`编辑角色 管理员` / `删除角色 管理员`), which is what makes them visible to `snapshot`; the user grid keeps a single tab stop by giving the action buttons `tabindex="0"` only on the active row.
- `announcePage()` in `main.ts` re-reports URL and title after each route change, so the bridge targets the page you're actually on.

## Data: `src/data/store.ts`

Users and roles live in one in-memory singleton (`users`, `roles` refs). There is no backend yet, so a reload returns the seed data in `src/data/users.ts`.

- Every write goes through `addUser` / `updateUser` / `removeUser` / `addRole` / `updateRole` / `removeRole`; they validate and throw Chinese messages that the dialogs render in `role="alert"`.
- Rules live there only: name required, email format + uniqueness, role label uniqueness, role id `^[a-z][a-z0-9-]{1,23}$` (immutable after create), a role that still has users cannot be deleted, and at least one role must remain.
- `resetStore()` restores the seeds; tests call it in `beforeEach`.
- A role id is the stable key (`Role = string`); rename only touches `label`, so user rows keep pointing at the same role.

## Permissions: `data-agent-confirm`

`createAppDriver()` in `src/agent/driver.ts` is the only place policy is decided — the console, WebMCP, the MCP server and the WebSocket bridge all go through the one driver, so no entry point can bypass it.

- The `policy` option maps `step.confirm` to `"confirm"`; `presence()` returns `confirm.ready && document.visibilityState !== "hidden"`, so an unattended page fails fast with `needs-person` instead of waiting five minutes.
- The `confirm` option renders the in-page prompt (`AgentConfirmHost.vue`) through `confirm.ask(...)`. `humanScope.run(...)` (from the package) bypasses the prompt for commands the person typed themselves (the DEV panel uses it) by flipping the counter the policy reads. `src/agent/confirm.ts` is now just `createConfirmBroker<PendingConfirm>()` + a `shallowRef` mirror; the old `askPerson` / `answerPerson` / `canAskPerson` / `setConfirmHost` / `resetPerson` forwards are gone.
- The prompt is a **native `<dialog>` + `showModal()`** teleported to `body`, not `window.confirm` and not a ui-sdk `Dialog`. Reason: an already-open ui-sdk dialog makes ui-sdk's overlay stack *queue* the second one, so the confirm never appeared and the agent's `press` hung until timeout. A native modal dialog goes straight into the top layer and sits above any open ui-sdk dialog.
- `allow` returns a `Promise<boolean>`, so nothing blocks and the page keeps rendering while it waits. Esc counts as "拒绝".
- Delete confirmation is attached to the **row-level** delete button (no other dialog is open at that moment), so the prompt appears normally.
- Form dialogs use `modal="trap-focus"` **plus `:close-on-outside-press="false"`**. `trap-focus` still treats any press on the page as "close me", so pressing 允许 in the confirm counted as an outside press: the form dialog closed first, the button the agent was about to press disappeared, and the step never finished. Keep that prop on every dialog that can be open while a confirm is up.
- If the prompt goes away without an answer (host unmounts, browser closes the dialog), `confirm.setReady(false)` / the `close` handler settle it as a refusal — the caller gets `The person said no to "…"` instead of waiting for its own timeout.
- The whole prompt is marked `data-agent-hidden`, so the agent can neither see it nor press its own "允许".
- Do not add a second policy elsewhere. A new entry point that calls `agent.act` inherits the gate for free.

## Seeing what the agent does: the highlight

`@ui-sdk-agent/driver/highlight` paints the component an agent is about to touch, so a person can follow along. It is framework-agnostic: the package draws, the host only answers "which element is this ref?".

- The adapter lives in `src/agent/driver.ts`: `createHighlight({ resolve: target => elementOf(target.ref) })` next to `humanScope` and `frames`, exported as `highlight`. No `pointAt` / `clearHighlights` wrappers — call sites use `highlight.mark(step)` / `highlight.clear()`. `elementOf` lives in `@ui-sdk/vue/observe`, so putting the lookup itself in the package would make the driver depend on Vue. Everything else — outline, chip, painting order, fade, watchdog — is in the package.
- The hook is `await highlight.mark(step)` inside the driver's `allow` option: the driver awaits it before every step, so highlighting there covers the console, the DEV panel, WebMCP and the WebSocket bridge at once. `mark()` waits a paint frame + 180 ms, so the ring is visible *before* the value changes.
- It only sets `data-uis-agent-target="current"` (plus a `position: fixed` `.uis-agent-chip` with the sentence `agent 设置「角色筛选」`) and clears it to `"settled"`, which the package's injected CSS fades out. Outline and box-shadow only — never layout, so nothing jumps.
- The chip is `popover="manual"` and listens for `toggle` in the capture phase for the same reason the glow does: a dialog's scrim arrives after the click handler returns, and anything not in the top layer gets dimmed under it. Do not move it back to a plain `z-index`.
- The fade-out is driven by `highlight.follow(driver.agent)` in `createAppDriver`: any change with `source === "agent"` settles whatever is in flight (a «press 创建 → 对话框关闭» change lands on the dialog, not on the button). A 3 s watchdog and `settle()` on a refused confirm cover steps that change nothing; `highlight.clear()` runs on every route change.
- Colors come from `--agent-highlight` in `src/style.css`; the package's CSS variables are `--uis-agent-target-tone` and `--uis-agent-fade-ms`. `prefers-reduced-motion` drops the pulse but keeps the ring.
- `packages/agent-driver/src/highlight.test.ts` locks the single-chip rule, the resolver/false cases, `follow` ignoring person-made changes and the top-layer attributes. There is no app-side highlight test: the adapter is one line (`elementOf(target.ref)`), the package already treats a throwing resolver as "not found", and `AgentPanel` / `AgentConfirmHost` / `app.boot` exercise the wiring end to end.

## 「agent 正在操作这个页面」

`@ui-sdk-agent/driver/affordances` draws one whole-viewport glow plus a badge while the driver is busy. `src/agent/driver.ts` only does `createAffordances().follow(driver)`; the app's `src/style.css` keeps the two colours (`--agent-highlight` / `--agent-wait`) and nothing else.

- It is **not** a border: `.uis-agent-glow` paints inset shadows inside a fixed `inset: 0` layer, so the edge fades into the page.
- **It lives in the top layer.** ui-sdk's dialogs, menus and toasts are `popover="manual"` + `showPopover()`, so no `z-index` can reach above them; the layer uses the same trick and re-enters on every state change. (`hidePopover()` + `showPopover()` throws if the state is off, hence the guard.)
- **A dialog is two popovers that arrive late.** `Backdrop` and the dialog panel each call `showPopover()` *after* the click handler returns — later than the last raise — so raising before the press is not enough: the scrim lands on top of the glow and dims it while the agent thinks. The layer listens for `toggle` / `beforetoggle` on `document` in the **capture** phase (the event does not bubble), ignores `newState === "closed"` and its own element, and re-raises in a **microtask** (before the next paint). A `MutationObserver` on `dialog[open]` covers native `showModal()`, whose `toggle` some engines never dispatch. Verified in headless Edge by sampling edge pixels: edge `87,89,157` (indigo glow over the scrim) vs `56,58,83` with `watchTopLayer: false`; `affordances.test.ts` locks the auto-raise, the self-toggle and the `closed` case.
- **A run has explicit edges.** The driver opens a run when `act()` starts and closes it when the call returns, not "1 s after it looked quiet"; `MIN_ON` (1.5 s) is the only concession so a 200 ms single-step command is still seen. The badge reads `agent 正在操作此页面 · 2/3`.
- **A task can outlive a run.** `driver.task.begin(label)` / `end()` (bridge `task`, MCP `page_task`, `window.agentTask` in dev) wrap a whole request: while a task is open the glow stays on between acts, so "switch page → open dialog → fill → submit" reads as one continuous operation. The label goes on the badge (`agent：添加角色并绑定用户 · 2/3`). Tasks nest, and 120 s without activity closes an abandoned one.
- **The idle timer is only a fallback.** It must never close the layer while `phase` is `busy` or `waiting`: a task open with the agent thinking for two seconds would otherwise blink off and come back on the next state change. Only `phase: "idle"` (no run, no task) may close it, still respecting `minOnMs`. `affordances.test.ts` locks this.
- Before `confirm.ask(...)` the driver switches to `phase: "waiting"`: the **component ring** steps aside (the confirm dialog is the thing to look at), but the glow **stays on and turns amber** with the badge reading `等待你确认`. No idle timer while waiting — the page must not look "quiet" when the agent is stuck on a person.
- `AgentConfirmHost` does **not** call `raiseFrame()` (the helper is gone): `watchTopLayer` (default on) sees the native dialog's `open` mutation and promotes the glow in a microtask, before the scrim is painted. Turn it off with `createAffordances({ watchTopLayer: false })` only if the host owns layer order itself.
- The layer is `pointer-events: none` and `aria-hidden` — it never blocks a click, never joins the accessibility tree, and never appears in `snapshot`.
- `prefers-reduced-motion` keeps a steady glow instead of the pulse (amber included). The badge text is the last-resort signal for anyone who misses the glow.

## WebSocket bridge

`attachBridge(driver, …)` in `src/agent/bridge.ts` (page side) + `bridge/server.mjs` (Node, no Vite dependency, a thin **project** adapter over `@ui-sdk-agent/driver/bridge/server`) connect the page to local callers. It works in dev **and** production on purpose: whether to expose it is a deployment decision, not a build flag.

```sh
pnpm bridge                                             # 127.0.0.1:5174（会先构建驱动包）
curl -s localhost:5174/agent/status
curl -s -X POST localhost:5174/agent -H 'Content-Type: application/json' \
  -d '{"method":"snapshot"}'
curl -s -X POST localhost:5174/agent -H 'Content-Type: application/json' \
  -d '{"method":"act","args":{"steps":[{"ref":"角色筛选","action":"setValue","args":["编辑"]}]}}'
```

- Methods: `snapshot`, `query`, `act`, `observe`, `task`, `wait`, `state`. Add `"target": "page-2"` (or a URL/title fragment) when several pages are connected.
- `task` takes `{"op":"begin"|"end"|"status","label":"…"}` and is the outer scope for a user request that needs several `act` calls (switch page → open dialog → fill → submit → confirm). While a task is open the glow stays lit between acts; it closes at `end`, or on its own after 120 s without activity. `begin` returns the live `{ open, label, depth, ageMs }`.
- Failures carry `{ code, message }` (`timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`), so a caller can tell "wait" from "no page" without parsing text.
- Page side defaults to `ws://127.0.0.1:5174/__agent`; set `VITE_AGENT_BRIDGE_URL` to change it, or to `off` to disable. `VITE_AGENT_BRIDGE_TOKEN` is appended as `?token=`.
- Safety: the package requires `host` / `port` / `origins` from the caller (no defaults, no env reads inside `packages/agent-driver/src`); it **refuses to start** on any non-loopback host without an `authenticate` hook, checks `Origin` on both the WS handshake and HTTP requests, sets no CORS header, and forwards `token`. The project shell owns `AGENT_BRIDGE_HOST/PORT/ORIGINS/TOKEN` and its defaults.

## MCP server

`mcp/ui-sdk-page.mjs` is a thin shell over `@ui-sdk-agent/driver/mcp`: six tools (`page_snapshot`, `page_query`, `page_act`, `page_observe`, `page_task`, `page_wait`) over stdio, bridge-only (no CDP, no `page_eval`). `bridge/server.mjs` additionally mounts the same tools over Streamable HTTP at `/mcp` **on the bridge's own port**, so the project runs two processes (Vite + bridge), not three.

- **The rule lives on the tool surface, not in docs.** `initialize` returns an `instructions` block whose first line is the task rule; `page_act`'s description repeats it where the decision is made; `page_task` takes a `label` that shows on the badge, so the agent has a reason to use it. Two acts within 30 s without a task add a `hint` to the result — the agent can't see the glow, so its state has to come back in the result.
- `page_wait` replaces "snapshot, sleep, snapshot": `appear` / `disappear` / `value` / `text` / `action` / `change` / `quiet`, and a timeout is an error with `code: "timeout"`, not `false`.
- `UI_SDK_BRIDGE_URL` (default `http://127.0.0.1:5174/agent`), `UI_SDK_BRIDGE_TOKEN` and `UI_SDK_BRIDGE_TARGET` are read **by the shell only**; the package's `runStdioServer` / `runHttpMcpServer` have no defaults and no env access.
- The mount composes two package pieces instead of adding a third server: `createBridgeServer({ routes: [{ path: "/mcp", handle }] })` plus `createMcpHttpHandler({ resolvePage: () => bridge.page(target) })`. `bridge.page()` returns a `PageGateway` over the in-process page registry, so MCP does not hop through `POST /agent`.
- MCP-side env lives in the bridge shell: `UI_SDK_MCP_OFF`, `UI_SDK_MCP_PATH` (default `/mcp`), `UI_SDK_MCP_TOKEN` (Bearer, distinct from the bridge token), `UI_SDK_MCP_ORIGINS`. Binding a non-loopback host without `UI_SDK_MCP_TOKEN` exits instead of exposing `/mcp` unauthenticated.
- Build first: `pnpm build:driver` (both shells import prebuilt entries under `dist/node/`).

Register it in the host's MCP config (Zhima reads `~/.zhima/mcp.json`):

```json
{ "mcpServers": { "ui-sdk-page": { "command": "node",
  "args": ["D:\\workspace\\ui-sdk\\mcp\\ui-sdk-page.mjs"],
  "env": { "UI_SDK_BRIDGE_URL": "http://127.0.0.1:5174/agent" } } } }
```

For HTTP the client entry is a URL instead of a command: `{ "type": "http", "url": "http://127.0.0.1:5174/mcp" }`, plus `Authorization: Bearer …` when the token is set. `pnpm bridge` starts both.

`node mcp/smoke-test.mjs` checks the protocol end to end (needs `pnpm dev` + `pnpm bridge`).

Known gaps still recorded in `docs/agent-roadmap.md`: act timeout, observe cursor, confirm fatigue, policy table, WebMCP task tool.

`packages/agent-driver/` implements the driver layer: `createDriver` + wait + task scope + affordances + highlight + bridge + MCP, all framework-agnostic. Its `README.md` is the contract; the app in `apps/web` is the reference integration.

## Component preview `/preview`

`src/views/ComponentsView.vue` shows every `@ui-sdk/vue` component in seven sections (actions / forms / nav / overlay / data / modes / parts) and puts a live theme editor next to it.

- `ModeDemos.vue` is the sixth: multi-select, date range, mixed checkbox, invalid/read-only, drawer sides — same components, other props.
- `PartsDemos.vue` is the seventh: the sub-parts that a root component's default markup never renders (Menu submenus / shortcuts / checkboxes / radio / context menu / items-as-data, Toolbar inputs and links, Select and Combobox groups / clear / select-all / search / value icons / arrow, Command pages and shortcuts, TriggerMenu groups, Listbox separators, `FieldControl` / field sets, `NumberInputScrubArea`, `OTPInputSeparator`, `RatingItem`, `DateInputSegment` / `TimeInputSegment`, `DatePickerClear`, ColorPicker channels / eyedropper / presets, custom `#token` slots, Tabs indicator, Tree checkboxes and `TreeItems`, ScrollArea corner / stick-to-end, NavigationMenu viewport and indicator, Drawer handle, Toast action / close, `Shortcut` + `Arrow` on Dialog / AlertDialog / Popover / Tooltip / HoverCard, Carousel indicators, ImageCropper grid, Waterfall axes / ticks / marks / bars). Coverage check: 381 exported value names, 368 appear in `src/`; the 13 that do not are the non-visual ones listed below.

- Every demo lives in `src/components/preview/demos/*.vue` inside a `DemoCard`; add a new component there, not in the page.
- `src/lib/theme.ts` owns the editable tokens. Only `--ui-*` from `@ui-sdk/core/dist/web.css` are touched; the components themselves ship no styles.
- Overrides are written to `document.documentElement.style`, never to a wrapper element: Dialog / Select / Toast / Menu portal to `body` and only read `:root`.
- `resolveColor()` mounts a hidden probe to read the computed colour, because the defaults are `light-dark(...)` / `var(...)` and the raw custom property is not a colour.
- The panel skeleton stays on Tailwind on purpose — if it themed itself, changing the theme could make the editor unreadable. Its preset buttons are ui-sdk `Button`s, so they double as preview.
- `onBeforeUnmount(clearTheme)` restores `web.css` when you leave the page.
- Several roots (Combobox / Autocomplete / DatePicker / Calendar / FileInput / ColorPicker / TokenInput / TriggerMenu) ignore `class`, so wrap them in a fixed-width `div` instead.
- `DatePicker` lays its input and its `DatePickerTrigger` / `DatePickerClear` out itself: the skin pulls them over the input's right padding with `margin-inline-start: -13 × spacing` and `-7 × spacing`, which only adds up with **direct children and `column-gap: 0`**. Wrapping the row in `div.flex.gap-1` shifted both buttons 4 px right and pushed the trigger's 24 px hit area 4 px outside the input's border (the arrow looked glued to / past the edge). Compare with the plain "Date Picker" card, which measures 8 px of inset; after dropping the wrapper ours matches it. Also note the skin lets a single `DatePicker` end up 4 px wider than its `14rem` root — that is the same in both cards, so leave it alone.
- No icon package is installed; demos avoid icon imports.
- `PartsDemos.vue` carries its own `<style>` block for geometry the default skin does not draw: the tabs indicator (`--active-tab-*`), menu/tree active rows (`--active-item-*`), `navigation-menu` viewport and indicator (`--viewport-*`), the select arrow (`--arrow-offset`), the scroll-area corner, and the waterfall bars. Everything colour-related still comes from `--ui-*`.
- Deliberately not demoed, because they are not visual parts: `CalendarKey` / `GridKey` / `EditorKey` / `FieldKey` / `MenubarKey` / `ToolbarKey` / `ToolbarGroupKey` (context keys), `OverlayHost` / `HostedToastRegion` / `DrawerOutlet` / `NotPlaced` (mount points), and `FormInputs` / `ListItems` (they need a `handle` / `parts` + `keyOf` from outside).
- Icon-only parts (`NumberInputIncrement`, `PaginationNext`, `CarouselPrevious`, `FileInputItemRemove`…) must stay empty or hold an inline `<svg>`: the skin draws its own glyph through `::before` + `mask` whenever the part has no `svg`, so a text glyph next to it shows twice.
  - The guard is `:not(:has(svg))`, so **any text passes it** — `›` in `TreeItemIndicator` and `-` in `OTPInputSeparator` (both taken straight from the docs examples) each drew a second glyph next to the masked one. Leave both empty; the skin's chevron already rotates on `data-expanded`.
  - Triggers (`select-`, `combobox-`, `navigation-menu-`, `accordion-`, `collapsible-trigger`) draw with `::after`, i.e. a chevron *after* the label — text there is correct. Same for parts whose glyph is complementary to a label (`toast-close`, `date-picker-clear`).
  - `Toggle` with an `aria-label` **and** visible text collapses: `[aria-label]:has(> [data-slot$="-icon"]:only-child)` forces `2rem` + `padding: 0`, and `:only-child` ignores text nodes, so the label is clipped. Use icon + `aria-label` only, or text without `aria-label`.
  - `PaginationFirst` / `PaginationLast` have **no rules at all** in `web.css` (measured 0×0); `PartsDemos.vue` gives them `size-8` + an inline double-chevron so they look like `PaginationPrevious` / `PaginationNext`.
  - `data-variant="fill"` on `ToggleIcon` is a hook only — the default skin has no rule for it, so a star stays outlined when pressed unless you fill it yourself.
- `CalendarDay`'s default text is `Intl`'s `{ day: "numeric" }`, which reads `16日` in zh-CN. Pass children (`{{ dayNumber(cell.date) }}`) for a bare number; the full date still reaches screen readers through the part's `aria-label`.
- `CalendarMonthSelect` / `CalendarYearSelect` are the native year/month jump controls, but the skin leaves them unstyled — give them Tailwind sizing plus `--ui-input` / `--ui-background` colours.
- Gaps in the default skin, worked around in `ModeDemos.vue`: `ComboboxChips` / `ComboboxChip` have no rules at all (style them with Tailwind + `--ui-muted`), `[data-type="dayPeriod"]` is fixed at `2.6ch` so a CJK `下午` clips to one glyph (widen to `5ch`), and a disabled `Slider` is not dimmed (add `opacity-60`).
- A range `DatePickerContent` needs the two grids inside one `div` (Tailwind `flex gap-3`); the skin only makes direct children span the full row, so two bare `CalendarGrid`s stack vertically. The head parts (`CalendarPrevious` / `CalendarHeading` / `CalendarNext`) stay direct children.

## TanStack Table / Form

This project pins `@tanstack/vue-table` v9 and `@tanstack/vue-form` v1. v9 is a rewrite of v8:

- Features are opt-in (`tableFeatures({ ... })`), and row models must be registered too (`createFilteredRowModel()`, `createSortedRowModel()`), otherwise state changes do not change rows.
- Use `useTable({ features, columns, data })`; pass `data` as a ref, not `data.value`.
- Read state through `table.atoms.<slice>` / computed values, not `table.Subscribe`.

The installed packages ship their own agent docs — read them before changing table code:

- `apps/web/node_modules/@tanstack/vue-table/skills/getting-started/SKILL.md`
- `apps/web/node_modules/@tanstack/vue-table/skills/table-state/SKILL.md`
- `apps/web/node_modules/@tanstack/vue-table/skills/migrate-v8-to-v9/SKILL.md`
