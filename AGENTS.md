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

The agent bridge is wired in `src/agent.ts` and `src/main.ts`: `createAgent()` exposes `snapshot` / `query` / `act`, DEV builds put it on `window.agent`, and `registerTools(agent, { allow })` publishes it over WebMCP.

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

`allowStep` in `src/agent.ts` is the only permission check in the app — the console bridge, WebMCP, the MCP server and the WebSocket bridge all go through it.

- Mark any write action with `data-agent-confirm="…"`. Unattended callers then get the in-page prompt (`AgentConfirmHost.vue`) with that text; refusing fails the step with `The person said no to "…"`.
- The prompt is a **native `<dialog>` + `showModal()`** teleported to `body`, not `window.confirm` and not a ui-sdk `Dialog`. Reason: an already-open ui-sdk dialog makes ui-sdk's overlay stack *queue* the second one, so the confirm never appeared and the agent's `press` hung until timeout. A native modal dialog goes straight into the top layer and sits above any open ui-sdk dialog.
- `allow` returns a `Promise<boolean>`, so nothing blocks and the page keeps rendering while it waits. Esc counts as "拒绝".
- Delete confirmation is attached to the **row-level** delete button (no other dialog is open at that moment), so the prompt appears normally.
- Form dialogs use `modal="trap-focus"` **plus `:close-on-outside-press="false"`**. `trap-focus` still treats any press on the page as "close me", so pressing 允许 in the confirm counted as an outside press: the form dialog closed first, the button the agent was about to press disappeared, and the step never finished. Keep that prop on every dialog that can be open while a confirm is up.
- If the prompt goes away without an answer (host unmounts, browser closes the dialog), `setConfirmHost(false)` / the `close` handler settle it as a refusal — the caller gets `The person said no to "…"` instead of waiting for its own timeout.
- The whole prompt is marked `data-agent-hidden`, so the agent can neither see it nor press its own "允许".
- Do not add a second policy elsewhere. A new entry point that calls `agent.act` inherits the gate for free.
- `withPersonPresent(...)` bypasses the prompt for commands the person typed themselves (the DEV panel uses it).

## Seeing what the agent does: the highlight

`src/lib/agent-highlight.ts` paints the component an agent is about to touch, so a person can follow along.

- The hook is `pointAt(step)` inside `allowStep`: core awaits `allow` before every step, so highlighting there covers the console, the DEV panel, WebMCP and the WebSocket bridge at once. `allowStep` has already waited a paint frame + 180 ms, so the ring is visible *before* the value changes.
- It only sets `data-agent-target="current"` (plus a `position: fixed` `.agent-chip` with the sentence `agent 设置「角色筛选」`) and clears it to `"settled"`, which the CSS fades out. Outline and box-shadow only — never layout, so nothing jumps.
- The fade-out is driven by `agent.subscribe` in `src/agent.ts`: any change with `source === "agent"` settles whatever is in flight (a «press 创建 → 对话框关闭» change lands on the dialog, not on the button). A 3 s watchdog and `settle()` on a refused confirm cover steps that change nothing; `clearHighlights()` runs on every route change.
- `allowStep` keeps a `WeakSet` of steps it has seen: core asks `options.allow` **and** the caller's `allow` in turn, and four entry points pass the same function, so without it every step would highlight and confirm twice.
- Colors come from `--agent-highlight` in `src/style.css`; `prefers-reduced-motion` drops the pulse but keeps the ring.

## 「agent 正在操作这个页面」

`src/lib/agent-frame.ts` adds one whole-viewport glow while steps are running, so anyone looking at the window knows an agent is driving.

- It is **not** a border: `.agent-frame-glow` paints two inset shadows (34 px and 120 px falloff) inside a fixed `inset: 0` layer, so the edge fades into the page over ~150 px.
- **It lives in the top layer.** ui-sdk's dialogs, menus and toasts are `popover="manual"` + `showPopover()`, so no `z-index` can reach above them; `.agent-frame` uses the same trick and `raiseToTop()` re-enters it on every step and every change. (`hidePopover()` + `showPopover()` throws if the state is off, hence the guard.)
- **A dialog is two popovers that arrive late.** `Backdrop` and the dialog panel each call `showPopover()` *after* the click handler returns — later than the last `raiseToTop()` — so raising before the press is not enough: the scrim lands on top of the glow and dims it for as long as the agent takes to think about the next step. `watchTopLayer()` closes that gap: it listens for `toggle` on `document` in the **capture** phase (the event does not bubble), ignores `newState !== "open"` and its own element (its own hide/show dispatches the same event), and re-raises inside `requestAnimationFrame` — one frame later both the backdrop and the panel are in, and the last entrant is the glow. Verified in a real browser by hit-testing `elementFromPoint` at the viewport edges: with the watcher the edge hit is `.agent-frame-glow`, without it the backdrop, and a dialog deliberately re-raised is back under the glow within a frame. `agent-frame.test.ts` locks the deferral, the self-toggle and the `closed` case.
- The breathing is that layer's `opacity` (0.4 ↔ 1, 2.2 s). The parent `.agent-frame` owns the on/off fade, so the two animations never fight.
- `allowStep` calls `agentBusy()` before it decides anything, and `agent.subscribe` calls it again on every `source === "agent"` change: a slow step (a save) does not let the glow go out mid-flight.
- **A run has explicit edges.** `agent.act` is exported as a wrapper (`src/agent.ts`) that calls `agentRunStart(steps.length)` before core runs and `agentRunEnd()` in `finally`. The glow therefore goes out when the call returns, not "1 s after it looked quiet"; `MIN_ON` (1.5 s) is the only concession so a 200 ms single-step command is still seen. `agentStep()` advances the badge (`agent 正在操作此页面 · 2/3`), and `agentRunEnd()` never closes while a confirm is waiting.
- **A task can outlive a run.** `agentTaskStart(label)` / `agentTaskEnd()` (bridge method `task`, MCP tool `page_task`, and `window.agentTask` in dev) wrap a whole request: while a task is open, `agentRunEnd()` only resets the badge progress and leaves the glow on, so "switch page → open dialog → fill → submit" reads as one continuous operation instead of blinking once per `act`. The label goes on the badge (`agent：添加角色并绑定用户 · 2/3`), which is the agent's only way to tell the person what it is doing. `agentTaskStatus()` reports `{ open, label, depth, since }`. Tasks nest and can interleave with acts; the last `end` closes, and 120 s without activity closes on its own in case a caller forgets. Without a task, everything behaves exactly as before — one `act`, one run, glow out when it returns.
- **Nothing else may close it mid-run.** `agentIdle()` is a no-op while `runs > 0` or `tasks > 0` — a route change (`router.afterEach` still calls it), a form closing, or any other "tidy up" request during a live act would otherwise cut the glow and make one act look like two. The end belongs to `agentRunEnd()` / `agentTaskEnd()` alone.
- The idle timer (1 s) is only a fallback for activity that never went through `act`; while a run is live its callback does nothing.
- Before `askPerson(...)` the same code calls `settle()` + `agentWaiting()`: the **component ring** steps aside (the confirm dialog is the thing to look at), but the glow **stays on and turns amber** (`--agent-wait`) with the badge reading `等待你确认`. It keeps breathing while the person thinks — no idle timer at all, because the page must not look "quiet" when the agent is actually stuck waiting.
- The amber stays until the run is over, not just until the answer: allowing switches back to `--agent-highlight` + `agent 正在操作此页面` (the remaining steps still run), and only `agentIdle()` at the end — or a refusal / Esc / timeout — turns it off.
- `AgentConfirmHost` calls `raiseAgentFrame()` right after `showModal()`: a native modal dialog enters the top layer later than the glow and would otherwise sit on top of it.
- The layer is `pointer-events: none` and `aria-hidden` — it never blocks a click, never joins the accessibility tree, and never appears in `snapshot`.
- `prefers-reduced-motion` keeps a steady 0.8 glow instead of the pulse (amber included). The badge text is the last-resort signal for anyone who misses the glow.

## WebSocket bridge

`src/bridge.ts` (page side) + `bridge/server.mjs` (Node, no Vite dependency) connect the page to local callers. It works in dev **and** production on purpose: whether to expose it is a deployment decision, not a build flag.

```sh
pnpm bridge                                             # 127.0.0.1:5174
curl -s localhost:5174/agent/status
curl -s -X POST localhost:5174/agent -H 'Content-Type: application/json' \
  -d '{"method":"snapshot"}'
curl -s -X POST localhost:5174/agent -H 'Content-Type: application/json' \
  -d '{"method":"act","args":{"steps":[{"ref":"角色筛选","action":"setValue","args":["编辑"]}]}}'
```

- Methods: `snapshot`, `query`, `act`, `observe`, `task`. Add `"target": "page-2"` (or a URL/title fragment) when several pages are connected.
- `task` takes `{"op":"begin"|"end"|"status","label":"…"}` and is the outer scope for a user request that needs several `act` calls (switch page → open dialog → fill → submit → confirm). While a task is open the glow stays lit between acts, so the person sees one continuous operation instead of a blink per call; it closes at `end`, or on its own after 120 s without activity. `begin` returns the live `{ open, label, depth, since }`, `end` without an open task is an error, and `status` only reads.
- Page side defaults to `ws://127.0.0.1:5174/__agent`; set `VITE_AGENT_BRIDGE_URL` to change it, or to `off` to disable.
- Safety: binds `127.0.0.1` only, checks `Origin` on both the WS handshake and HTTP requests, sets no CORS header, and supports `AGENT_BRIDGE_TOKEN`. In production set the token, and keep the port off any public interface.

## MCP server

`mcp/ui-sdk-page.mjs` exposes the bridge as MCP tools (`page_snapshot`, `page_query`, `page_act`, `page_observe`, `page_task`, `page_eval`), zero dependencies. Two backends:

- **The rule lives on the tool surface, not in docs.** `initialize` returns an `instructions` block whose first line is the task rule; `page_act`'s description repeats it where the decision is made; `page_task` takes a `label` that shows on the badge, so the agent has a reason to use it. `page_act` results echo `{ task }`, and two acts within 30 s without a task add a `hint` — the agent can't see the glow, so its state has to come back in the result.
- `UI_SDK_BRIDGE_URL=http://127.0.0.1:5174/agent` — uses the WebSocket bridge; no debug port needed. `page_eval` is unavailable here.
- unset — talks CDP directly; needs a browser started with `--remote-debugging-port`, and `page_eval` works.

Register it in the host's MCP config (Zhima reads `~/.zhima/mcp.json`):

```json
{ "mcpServers": { "ui-sdk-page": { "command": "node",
  "args": ["D:\\workspace\\ui-sdk\\mcp\\ui-sdk-page.mjs"],
  "env": { "UI_SDK_BRIDGE_URL": "http://127.0.0.1:5174/agent" } } } }
```

`node mcp/smoke-test.mjs` checks the protocol end to end.

Recorded but not implemented: `docs/agent-roadmap.md` lists the known gaps (act timeout, observe cursor, `page_wait`, confirm fatigue, policy table, WebMCP task tool…), each with the file and line it was measured at.

`packages/agent-driver/` is where those gaps land: `src/types.ts` is the interface draft (types only, no implementation), `README.md` draws the boundary — framework-agnostic core, bridge and MCP as adapters, identity left to the host.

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
