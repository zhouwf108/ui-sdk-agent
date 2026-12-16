# Agent 能力优化清单

> 状态：2026-12-04 记录；**2026-12-15 追加「上游 beta.25 复核」一节**。
> 其中一批已在 `packages/agent-driver` 0.1.0-alpha.0 落地，其余仍是待办；每条都基于当时的代码核对，
> 证据写到文件:行，改动前请自行确认行号是否漂移。
> 旧条目里提到 `page_eval` / CDP 的部分已经删掉或被桥取代，保留作历史；以复核一节为准。

## 已落地（0.1.0-alpha.0）

- **B1 `page_wait`**：7 种条件，超时是 `code: "timeout"` 的错误而不是 `ok:false`。
- **C3 无人值守快速失败**：driver 的 `presence()` 为假时直接 `needs-person`，不弹框、不等 5 分钟。
- **D2 `page_eval`**：整个移除（连 CDP 后端一起），没有「默认关」这种半开状态。
- **E2 工具列表随后端裁剪**：MCP 固定六个工具、桥是唯一后端，不再有两套工具面。
- **E3 协议层单测**：`mcp.test.ts`（14）、`remote.test.ts`（6）。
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
| A1 | P0 | `act` 端到端超时 | `src/bridge.ts`, `src/remote.ts`, `src/mcp.ts` | 卡死不再拖死调用方，超时不再错报 `no-page` |
| A2 | P0 | `observe` 游标（缓冲已有上限） | `src/gateway.ts` | 增量读取不重复 |
| A3 | P0 | `page_targets` 选页 | `scripts/server.mjs`, `scripts/mcp-stdio.mjs` | 多标签可切 |
| B1 | P1 | `page_wait` 等待条件 | 桥 + MCP | 消灭轮询，最省 token |
| B2 | P1 | ~~`act` 失败带组件现状~~（beta.25 已收走，见下） | — | 官方失败消息已带 labels / actions / disabled |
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

- 问题（2026-12-15 复核，仍成立）：`packages/agent-driver/src/bridge.ts:65` 的 `dispatch("act")` 直接 `await`，没有任何超时 —— WebSocket 桥这条路上组件返回未决 Promise（保存、异步校验）时，调用方永久挂着，页面呼吸光与角标也一直亮。
- HTTP 那条路（`src/remote.ts:67,84`）只有 `AbortSignal.timeout(320_000)`，而且超时被 `networkError()`（`remote.ts:57-64`）归成 `no-page`，对外报「连不上桥」。页面明明连着，只是没返回 —— 这是比「没超时」更坏的错报。
- 上游没有兜住：core 唯一的 `timeout` 只包 `allow` 的等待（`agent.js:1460` 附近的 `options.timeout ?? 3e5`），`perform()` 对组件 api 的 Promise 不做 race。
- 做法：`dispatch("act")` 加 `timeoutMs`（默认值待定；含 `confirm` 的调用单独放宽），超时返回 `{ ok:false, error:{ code:"timeout", step } }`，`finally` 里收尾呼吸光与任务态；`remote.ts` 把 `AbortSignal.timeout` 的 `TimeoutError` 单独映射成 `timeout` 而不是 `no-page`；MCP 的 `page_act` 透传该参数。
- 前置：默认值要等 core `#2231`（等弹窗画完再执行下一步）那批时序改动落地再定，否则定完还得改一次。
- 验收：单测里 stub 一个永不 resolve 的 act；断言 50ms 后返回 `timeout`，且 `agentTaskStatus()` 不再显示进行中；再补一条「HTTP 320s 超时 → `timeout` 而不是 `no-page`」。

### A2 `observe` 环形缓冲 + 游标

- 问题（2026-12-15 更正）：`packages/agent-driver/src/gateway.ts:13` 已经做了 200 条上限（`log.length > 200` 时 `shift()`），**「只增不减」不成立**；`clear:true` 也不会丢「读→清」之间的改动（同一次同步调用里先拷贝后清空）。真正剩下的是**没有游标**：不带 `clear` 重复读会反复拿到同一批最多 200 条，两次读之间超过 200 条则静默丢最旧的。
- 做法：加单调 `seq`，`observe({ since })` 按游标返回并附 `nextSeq`；`clear` 保留作兼容。
- 验收：连续推送 1000 条后长度不超上限；两次增量读取无重复、无遗漏。
- 备注：`page_observe` 面向的是「谁改了什么」这种给人看的审计，不是高频增量流，所以收益低于 A1/A3。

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

- 状态（2026-12-15）：**基本被官方收走了，降级**。beta.25 的失败消息本身带诊断，不再「只有一句话」：`No component "X" on the page. Its labels: …`、`… takes no <action> now. It takes: …`、`… is disabled now.`、`… changed nothing: it is still …`、`… is already <value>, so nothing changed.`（`agent.js:801,1067,1642,2133,2141`）。
- 剩下的一点增量：把这些写成**结构化字段**（`actions` / `disabled` / `offPage` / `section`）而不是散文，agent 少一次解析。收益低，不单独立项。
- 结论：不单独做。等真有人反馈「模型读不懂那句话」再补。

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

## 上游 `@ui-sdk/core` · beta.25 复核（2026-12-15）

### 已让位：官方收走的地盘

- **步骤自证**：beta.25 的 `act` 能表达 `expect`（只校验、不改动、绕过 `allow`）、「已经是目标值」直接返回没变化、`warning` 报文案与取值同名。于是 `page_wait` 的 `value` / `text` / `action` 只留给真正的异步场景（弹窗、骨架屏、保存回写），描述已改。
- **同 act 内确认去重**：`perform()` 用 `asked` Set 按 `[args, confirm]` 去重完全相同的重复步骤。我们的确认去重理由收缩到「跨 step / 跨 act」，`createConfirmBroker()` 的单飞仍然必要。
- **先看后做**：`agentTools` 的 act 描述改成「按任务措辞直接排步骤，不必先 snapshot」。`mcp.ts` 的 `DEFAULT_INSTRUCTIONS` 第 2 条原本相反，已改；工具描述同步补了空组件过滤、`offPage`、`more` / `closed` 条目与 `expect` 语义。

### 跟随中（未做）

- `warning` 不进 `StepDecision`：实测（2026-12-15，core beta.25，真实组件）`act` 的 `steps` 有 2 条时 `allow` 只被调用 1 次——`expect` 在 `perform()` 里直接 return，不经过 `allow`；一次「先开列表再选值」又会为同一步多记一条。`decisions` 是放行日志而不是 `steps` 的索引表，按 `steps[].step` 去并会把 warning 挂到错的一步或直接丢掉，因此 warning 只留在 core 原生的 `steps[].warning`（失败时并进 `error.message`）。
- 官方 `#2231`（等弹窗画完再执行下一步）合入后，highlight 的 `dwellMs` / `watchdogMs` 与「等弹窗再动」的编排可能再次变多余。

### 发版口径

- 本轮升到 `0.1.0-beta.2`，peer 收紧为 `>=0.1.0-beta.25 <0.2`：行为跟着官方走，消费方必须同升 core，不能静默沿用旧语义。
- 文档同步：`README` / `README.en.md` / `docs/llms.txt` / `docs/protocol.md` / `docs/agents.md`。`docs/agents.md` 里那段给模型的提示与 `mcp.ts` 的 `DEFAULT_INSTRUCTIONS` 逐字相同，`docs.test.ts` 会比对，防止只改一边。

### 可靠性复核（A 组：`act` 超时 / `observe` 游标 / `page_targets`，2026-12-15）

逐条看过代码和 core 的实现后，结论是**三项都仍有必要，但都不进这个版本**。

| 条目 | 升级后是否还成立 | 依据 | 建议 |
| --- | --- | --- | --- |
| A1 `act` 超时 | **成立，且比原来更明确** | core 唯一的 `timeout` 只包 `allow`（`agent.js:1460` 附近），`perform()` 不对组件 api 的 Promise 做 race；`bridge.ts:65` 无超时；`remote.ts:84` 的 320s `AbortSignal.timeout` 被归成 `no-page`，错报「连不上桥」 | `0.1.0-beta.3` 或 `0.2`，默认值等 `#2231` 落地再定 |
| A2 `observe` 游标 | **降级** | `gateway.ts:13` 已有 200 条上限，「只增不减」不成立；`clear` 也不丢事件。只剩「重复读拿同一批」「两次读之间超 200 条静默丢最旧」 | 不排期 |
| A3 `page_targets` | **成立，但属宿主** | 包只能给工具定义，页面清单只有调用方后端知道；`createMcpServer` 目前没有「可选工具由宿主提供」的机制 | 先定 API（可选 `targets` 提供者），再谈工具 |

不放进 `0.1.0-beta.2` 的理由是「一次发版只改一类东西」：这个版本的行为变化已经有两处
（instructions / 工具描述的口径、peer 收紧到 beta.25）。再叠一条「`page_act` 现在可能返回 `timeout`」，
出问题时就没法从现象反推是哪一条改的，回滚粒度也一起变粗。beta 迭代快，`beta.3` 立刻带这批完全来得及。

**顺带记一条真错报**：`mcp.ts:288` 的 `serverInfo.version` 兜底是硬编码 `"0.1.0"`，`/mcp` 对外报的版本
因此不是这个包的真实版本。它属于下面「契约漏洞」的第 1 条。

### 契约漏洞复核（对话里那张「P0 · 契约漏洞」清单，2026-12-15）

四条都是「类型/文档声明了，实现没做到」。逐条回到代码复核，**全部仍然成立**：

| # | 问题 | 今天的位置 | 性质 |
| --- | --- | --- | --- |
| 1 | MCP 握手版本硬编码 `0.1.0` | `src/mcp.ts:288` `options.version ?? "0.1.0"`；`scripts/server.mjs` 不传 | 对外报错值 |
| 2a | `DriverOptions.document` 没人读 | `src/types.ts:403` 声明；`src` 里 `document` 只出现在 affordances / highlight / webmcp 各自的选项上 | 不可实现：core 的 `createAgent` 不接 document |
| 2b | `DriverOptions.name` 没人读 | `src/types.ts:398` 声明；`DriverState` 也没有 name 字段，审计还没做。示例 `apps/web/src/agent/driver.ts:32` 还在传 `"ui-sdk 示例页"` | 无落点 |
| 2c | `DriverOptions.onError` 没人读 | `src/types.ts:416` 声明；`onStep` / `presence` / `notify` 抛错仍被静默吞掉 | 缺出口 |
| 3 | `ActOptions.confirmTimeout` 没实现 | `src/types.ts:264` 声明；`driver.ts:87` 只读构造期 `confirmTimeoutMs`，`ask()` 在 229 行用它 | 可做（run 级覆盖） |
| 4 | `allow` 在 policy 已 `deny` 后仍执行 | `src/driver.ts:193` 先调 allow，`195` 才判断 verdict | 顺序错，被拒的步骤仍会高亮/记日志 |

> 上表行号是**修复前**的快照；本版改动后 `mcp.ts` / `driver.ts` 的行号已经下移，别再照抄。

与 A 组的区别：这四条不改正常路径的成功/失败语义，只是让实现追上已经声明的契约，所以适合并进本次发版；
A1 会新增一种失败结果（`timeout`）、默认值还要等上游 `#2231`，才必须单独占一个版本。

处置（2026-12-15 已定，全部进 `0.1.0-beta.2`）：

- **1 接线**：新增 `packages/agent-driver/scripts/build.mjs`，打包时从 `package.json` 读版本并用 esbuild
  `--define:__DRIVER_VERSION__` 注入；源码直跑（测试、`tsx`）回落 `0.0.0-dev`。构建产物里能直接看到
  `var PKG_VERSION = true ? "0.1.0-beta.2" : "0.0.0-dev"`
- **2a / 2b / 2c 全删**：`document` 架构上做不到、`name` 没有落点、`onError` 能被宿主自己包一层
  try/catch 替代。等 P3 审计有了真实落点，再把「错误出口」连同审计一起加回。示例页传的
  `name: "ui-sdk 示例页"` 一并删掉
- **3 接线**：`confirmTimeout` 写进 `RunRecord`，`ask()` 优先用它（`??` 构造期的 `confirmTimeoutMs`）
- **4 早返回**：`classify()` 在策略已 `deny` 时不再调 `allow` —— 它的返回值本来就会被忽略，副作用却会留下
- 单测：`driver.test.ts` 加「deny 时不调 allow」「`ActOptions.confirmTimeout` 覆盖构造期值」；
  `mcp.test.ts` 加「`serverInfo.version` 显式传参优先、没有注入时不冒充发布版」

### U1 covered 的边界（现场复核，结论已修正）

- **covered 是有效的**，前提是弹层给背后内容写了 `[inert]`。实测（2026-12-15，core 0.1.0-beta.25，预览页默认 `modal` 的 Dialog）：开着对话框时 `page_act press「删除项目」` 返回
  `删除项目 (c108) is behind 命令 (c184), which is open. Finish that or close it first.`
- **之前的判断要撤回**：`新增用户` 弹窗开着时能按到背后行内按钮，不是 core 的缺口，而是我们显式用了 `modal="trap-focus"`（`UserFormDialog.vue:114`、`RoleFormDialog.vue:109`）。`dialog.d.ts` 的原文是：`true` 让整页 inert、不可滚动；`"trap-focus"` 只锁焦点，**页面仍可滚动和点击**。所以 agent 按到背后按钮符合这个模式的设计。
- **要遮挡就改模式——已解决**（2026-12-15）：两个表单弹窗改成 `modal` 后 covered 立刻生效（`删除 陈可 (c10) is behind 新增用户 (c18), which is open.`）。第一版只改了模式，结果确认框「看得见、点不动」——按钮能拿到焦点环，所以**不是 inert**，是层级：core 的 `raiseAbovePopups`（`layers.js:98-119`）在 `toggle` 时把 ui-sdk 自己的层抬到任何非自管 top layer 元素之上，点击被弹窗遮罩吃掉。
- **解法是 core 公开的 `bindPersistentLayer(el)`**（`@ui-sdk/core` 导出，文档原话「Keeps an element usable across layers, including modal popups」）：在 `showModal()` 之前登记，它会给每个活动层 `layer.keep(el)`（免于 inert）并让 toggle 走 `raiseOnTop` 而不是抬 ui-sdk 层。实测（同一天，同一页面）：点「允许」→ 用户写入列表；点「拒绝」→ `refused`、没有任何写入、表单弹窗保持打开、已填值不丢。
- **对宿主的要求**：确认框这类放在 `body` 下的原生弹层 UI，只要页面里会有 `modal` 弹窗，就必须 `bindPersistentLayer`；否则 agent 的写操作会卡在人点不动的那一步。
- **仍未确认的一条**：`AgentConfirmHost.vue` 用原生 `<dialog>`（注释写明是为了避开 ui-sdk 弹窗嵌套），而 `showModal()` 不写 `[inert]`，`isInertBox` 只认 `el.closest("[inert]")`（`agent.js:1538` 附近）。推断 core 看不见它的模态，但 act 会被确认阻塞、没法并发验证，**属未实测**；要提上游得先补一个可跑的最小复现。
- **状态**：仅登记，暂不提上游。等 beta.25 适配收尾再决定是否值得按 vercel-labs/ui 的 issue 模板提交。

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
