# Agent 能力优化清单

> 状态：2026-12-04 记录。**其中一批已在 `packages/agent-driver` 0.1.0-alpha.0 落地**，
> 其余仍是待办；每条都基于当时的代码核对，证据写到文件:行，改动前请自行确认行号是否漂移。

## 已落地（0.1.0-alpha.0）

- **B1 `page_wait`**：7 种条件，超时是 `code: "timeout"` 的错误而不是 `ok:false`。
- **C3 无人值守快速失败**：driver 的 `presence()` 为假时直接 `needs-person`，不弹框、不等 5 分钟。
- **D2 `page_eval`**：整个移除（连 CDP 后端一起），没有「默认关」这种半开状态。
- **E2 工具列表随后端裁剪**：MCP 固定六个工具、桥是唯一后端，不再有两套工具面。
- **E3 协议层单测**：`mcp.test.ts`（14）、`bridge-server.test.ts`（8）、`remote.test.ts`（6）。
- **视觉层收敛**：逐组件高亮从应用搬进 `@ui-sdk-agent/driver/highlight`，宿主只注入 `resolve(ref) → Element`（Vue 用 `elementOf`），包内负责描边、top layer 角标、dwell 与兜底。
- **WebMCP 与确认队列收敛**：`/webmcp`（自己注册 `agentTools`，执行走 driver；不用 core 的 `registerTools`，WeakMap 查表会落空）、`/confirm`（`createConfirmBroker()`：单飞、可中止、卸载收尾、默认不就绪）。应用侧只剩 `shallowRef` 绑定与 `onError`。
- **策略辅助收进根入口**：`createHumanScope()`（「这一段是人发的」，计数 + 异常归零）与 `onStep`（每一步的只读观察点）。应用侧原来的 `withPersonPresent` 与 `allow` 里的日志都改用它。
- **A2 的一部分**：页面侧 `localGateway` 保留 200 条环形日志；游标（`since`）还没做。
- **D3 的一部分**：`audit` 钩子已接（工具、身份、裁决、耗时、结果）；落库仍在宿主。

## 现状盘点

- **一个策略点**：`createAppDriver()` 的 `policy`（`apps/web/src/agent/driver.ts`）——控制台、DEV 面板、WebMCP、WebSocket 桥、MCP 全从这个 driver 过。
- **五个入口**：`window.agent`（dev）、`AgentPanel`（命令解析）、WebMCP（`packages/agent-driver/src/webmcp.ts`，应用侧 `src/agent/webmcp.ts` 只给 `onError`）、WebSocket 桥（`src/agent/bridge.ts` + `scripts/server.mjs`）、MCP（`scripts/mcp-stdio.mjs`，6 个工具，桥是唯一后端）。
- **三层可见性**：组件光圈（`@ui-sdk-agent/driver/highlight`，宿主注入 ref 解析）→ 整屏呼吸（`/affordances`）→ 角标文字。
- **两级作用域**：`run`（一次 act）与 `task`（一次用户请求，可跨 act）。

## Agent 能力与框架的边界（已核对）

- `createAgent` / `registerTools` / `agentTools` 定义在 **`@ui-sdk/core/agent`**；`@ui-sdk/vue/agent` 只是 150 字节的 re-export。
- 页面登记（snapshot/query/act 能看到的组件）也在 core：`page/observe/registry.js` 的 `install()` 挂到 `foundation/kernel/watchers.js`，属 kernel 级钩子，与 UI 框架无关。
- 结论：**agent 侧只需要 `@ui-sdk/core`，不依赖 Vue**。`@ui-sdk/vue` 只负责把 core primitive 挂到 Vue 的 DOM 上。
- 两个附带事实：
  - `data-agent-confirm` / `data-agent-hidden` / `data-agent-secret` 都是 DOM 属性，任何框架只要透传 attrs 就生效。
  - `source`（`components/header.vue:24` 这类来源定位）只在 dev 构建、且来自 `data-review-loc` 或 Svelte 自带信息；`@ui-sdk/vue` 不会自动写这个属性，要自己加。

## 优先级总表

| # | 级别 | 事项 | 主要触及 | 收益 |
|---|---|---|---|---|
| A1 | P0 | `act` 端到端超时 | `src/bridge.ts`, `scripts/mcp-stdio.mjs` | 卡死不再拖死调用方 |
| A2 | P0 | `observe` 环形缓冲 + 游标 | `src/bridge.ts`, `scripts/mcp-stdio.mjs` | 长会话不吃内存、增量不丢 |
| A3 | P0 | `page_targets` 选页 | `scripts/server.mjs`, `scripts/mcp-stdio.mjs` | 多标签可切 |
| B1 | P1 | `page_wait` 等待条件 | 桥 + MCP | 消灭轮询，最省 token |
| B2 | P1 | `act` 失败带组件现状 | `src/bridge.ts` | 少一次「失败→快照→猜」 |
| B3 | P1 | `page_query` 返回总数 | MCP | 翻页决策不靠猜 |
| B4 | P1 | 更多状态机提示 | `src/agent/bridge.ts` | 减少无效重复动作 |
| C1 | P2 | 高亮结果态（成功/失败） | `packages/agent-driver/src/highlight.ts` | 人看得出成败 |
| C2 | P2 | 确认「本任务内不再问同类」 | `packages/agent-driver/src/confirm.ts`, `AgentConfirmHost.vue` | 降低确认疲劳 |
| C3 | P2 | 无人值守快速失败 | 已落地：`/confirm` 默认不就绪 + driver `presence()` | 不等满 5 分钟 |
| C4 | P2 | 角标展开最近 3 步 | `packages/agent-driver/src/highlight.ts` | 人可追溯 |
| D1 | P3 | 兜底策略表（读/写/删） | `src/agent/driver.ts` | 漏标 confirm 不再裸奔 |
| D2 | P3 | `page_eval` 默认关 | `scripts/mcp-stdio.mjs` | 收掉绕过 act 的逃生口 |
| D3 | P3 | 审计留痕 | 桥 + MCP | 可复盘「谁批了什么」 |
| E1 | P4 | WebMCP 补 `page_task` | `packages/agent-driver/src/webmcp.ts` | 浏览器 agent 也有任务域 |
| E2 | P4 | 工具列表随后端裁剪 | MCP | 少一次必错的试错 |
| E3 | P4 | 协议层单测 | `mcp/` | 防协议回归 |

---

## P0 · 可靠性

### A1 `act` 端到端超时

- 问题：`src/bridge.ts:51` 直接 `await agent.act(...)`。确认框有 core 的 5 分钟 abort 兜底，但组件自身若返回未决 Promise（保存、异步校验），调用方会一直挂着，同时页面呼吸光与角标保持点亮。
- 做法：桥的 `dispatch("act")` 加 `timeoutMs`（默认 30s；含 `confirm` 的调用单独放宽）。超时返回 `{ ok:false, error:{ code:"timeout", step } }`，并在 `finally` 里 `settle()` + `agentIdle()` 收尾。MCP 的 `page_act` 透传该参数。
- 验收：`bridge` 单测里 stub 一个永不 resolve 的 act；断言 30s（测试用 50ms）后返回 timeout，且 `agentTaskStatus()` 不再显示进行中。

### A2 `observe` 环形缓冲 + 游标

- 问题：`src/bridge.ts:38` 的 `__uiSdkChangeLog.push` 只增不减；`clear:true` 会丢掉「读→清」之间新产生的改动。
- 做法：固定容量（如 500）的环形数组 + 单调 `seq`；`observe({ since })` 按游标返回，附 `nextSeq`。保留 `clear` 作为兼容。
- 验收：连续推送 1000 条后长度不超上限；两次增量读取无重复、无遗漏。

### A3 `page_targets` 选页

- 问题：桥的 HTTP 支持 `target`，但 MCP 只有启动期常量 `UI_SDK_BRIDGE_TARGET`（`scripts/mcp-stdio.mjs:28`），会话中无法切换标签页。
- 做法：新增 `page_targets`（列出 `id`/`url`/`title`/当前选中），并允许 `page_*` 带 `target`；CDP 后端同步支持「按 url 片段选 target」。
- 验收：开两个标签，一次会话内先后对两个页面执行 snapshot。

---

## P1 · agent 效率

### B1 `page_wait`（投入最小、收益最大）

- 问题：跨页、异步保存只能靠反复 `page_snapshot` 轮询。
- 做法：`page_wait { ref?, gone?, value?, text?, timeoutMs = 5000 }`。实现基于 `agent.subscribe` + 短间隔复查；满足即返回，超时返回当前相关组件的状态片段（不是整页）。
- 验收：点「保存」后 `page_wait { text: "已保存" }` 一次成功；不满足时 5s 返回 `{ ok:false }` 且带现状。

### B2 `act` 失败时返回组件现状

- 问题：`error` 只有一句话，agent 常因「动作不在 `actions` 里」「ref 已变」而试错。
- 做法：失败 step 附带该组件的 `actions` / `disabled` / `offPage` / `section`（core 的 `snapshot` 已有这些字段）。core 的 `act` 本来就返回 `appeared / values / open / gone`，顺带在 `AgentPanel.describeSteps` 里展示 `appeared`。
- 验收：对禁用按钮 press，返回里能看到它当前的 `actions: []` 与原因。

### B3 `page_query` 返回总数

- 问题：50 条上限 + `note`，但 agent 不知道还剩多少。
- 做法：返回 `{ items, total, hasMore }`（总数可只报「已知下限」）。

### B4 更多状态机提示

- 现状：`src/bridge.ts:57` 只在「两次 act 间隔 <30s 且没包任务」时提示 begin。
- 可加：dialog 打开但 task 未开；上一步 `changes` 为空（no-op，别重复点）；confirm 刚被拒（别重试）；task 开了 5 分钟没 end。

---

## P2 · 人机协同

### C1 高亮结果态

- 现状：pending → settled 淡出，看不出成功/失败。
- 做法：`packages/agent-driver/src/highlight.ts` 增加 success / failure 两个终态（绿/红描边，一帧后淡出）；由 `act` 结果驱动，失败时也调用。

### C2 确认「本任务内不再问同类」

- 现状：跨页流程会连问 2–3 次等价确认。
- 做法：`data-agent-confirm` 支持分组键（如 `data-agent-confirm-group="user-write"`），确认框多一个「本次任务内允许同类」；决定写入审计日志。

### C3 无人值守快速失败

- 现状：`packages/agent-driver/src/confirm.ts` 在队列不就绪时立即拒绝；driver 的 `presence()` 再加 `visibilityState`。
- 做法：`document.visibilityState === "hidden"` 或 60s 无用户输入 → 直接回 `needs-person`，不占满 core 的 5 分钟。

### C4 角标展开最近 3 步

- 现状：角标只有 `label` + `2/3`。
- 做法：复用 `observe` 的 change 流，hover 展开最近三步（组件名 + 动作）。

---

## P3 · 安全与审计

### D1 兜底策略表

- 问题：现在完全靠 `data-agent-confirm`，漏标即裸奔。
- 做法：`allowStep` 里加一张 `component + action → allow / confirm / deny` 的表，与 `data-agent-confirm` 取并集（更严格者胜）。删除类动作建议 deny 或双确认。

### D2 `page_eval` 默认关

- 问题：CDP 后端常开（`scripts/mcp-stdio.mjs:286`），且 eval 不经过 `allow`，等于绕过确认。
- 做法：默认不暴露；`UI_SDK_ALLOW_EVAL=1` 才注册。

### D3 审计留痕

- 做法：`{ caller, task, steps, decision, changes }` 追加到 localStorage 环形缓冲，MCP 加只读 `page_audit`。caller 需要入口在调用前打标（console / panel / webmcp / bridge / mcp）。

---

## P4 · 工程化

### E1 WebMCP 补 `page_task`

- 问题：`registerTools` 只注册三个工具（`@ui-sdk/core` 的 `agent.d.ts:279` 无扩展参数），浏览器内置 agent 没有任务作用域，长流程会闪。
- 做法：`src/main.ts:45` 之后自行调用 `document.modelContext.registerTool` 补一个 `page_task`，实现同桥（`agentTaskStart/End/Status`），存在性判断后再注册。

### E2 工具列表随后端裁剪

- 问题：桥后端调用 `page_eval` 必报错，但工具仍在列表里。
- 做法：`pickBackend()` 的结果决定 `tools/list` 返回哪些。

### E3 协议层单测

- 补：工具 schema 快照、错误码路径、task 生命周期（begin/end/120s 自动关）、并发两个 act 的串行性。

---

## 明确不做

- **不给桥加任意 JS 执行**：`page_eval` 只留 CDP 调试，桥端点保持「只认语义动作」。
- **不让 task 承担规划**：`task` 只标记「同一件事还在进行」，规划交给宿主的 todo；加子任务/progress 会立刻和宿主打架。
- **不让 `observe` 自动清空**：和增量读取冲突，用游标解决。

## 建议落地顺序

1. **B1 `page_wait`** + **A1 超时** + **E2/D2 安全边界**（一轮可做完，收益最直接）
2. A2、B2、B4（把「失败与卡死」的信息补齐）
3. A3、C1–C4（多页面与人的体感）
4. D1、D3、E1、E3（策略、审计、对齐、防回归）
