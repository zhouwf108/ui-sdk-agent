# @ui-sdk-agent/driver

[English](https://github.com/zhouwf108/ui-sdk-agent/blob/main/packages/agent-driver/README.en.md) · 简体中文

> 给 `@ui-sdk/core` 的页面 agent 加一层与 UI 框架无关的驱动：策略与确认、任务作用域、`wait`、可见反馈，以及桥与 MCP 的**协议**实现。
>
> 它不是模型，也不是 agent 框架，不渲染任何组件；也不提供服务——桥和 MCP 怎么监听、怎么鉴权、进程跑在哪，由调用方的后端决定。

`@ui-sdk/core` 负责「页面上有什么、怎么改」：`createAgent` 的 `snapshot` / `query` / `act`、变更流，以及 `data-agent-confirm` / `data-agent-hidden` / `data-agent-secret` 三个安全属性。本包负责改之前和改之后的事：

- 这一步准不准（`policy` / `presence` / `confirm` / `allow`）
- 一次用户请求跨多次 `act` 时算不算同一件事（`task`）
- 等异步结果，而不是 `setTimeout` 轮询（`wait`）
- 人怎么看见 agent 在做什么（`highlight` / `affordances`）
- 外部调用方怎么进来（`bridge` / MCP / WebMCP）

框架只出现在宿主侧：包只知道 DOM 和 core。

面向 agent 的入口：`docs/llms.txt`（入口表、硬约束、常见错误）、`docs/agents.md`（把 agent 接进页面的做法与验收清单）。

## 动手看看

两段演示都是芝麻客户端（Zhima）通过 MCP 调用这个包操作真实页面：`page_task` 包住跨页流程，`page_act` 执行动作，每一步先高亮目标组件，整屏轮廓呼吸；需要人确认时轮廓换成等待色，由人点「允许」。

> 演示用的是芝麻客户端，但包本身与具体 agent 无关。任何能调 MCP 工具的客户端——IDE 里的编码 agent、自研的内部工具、一段脚本——面对的是同一套工具面、同一条 `policy → presence → confirm` 路径，确认框照样必须人点。

**新增一个角色，再把新用户绑到这个角色上**（跨两个页面、两次确认）：

![芝麻客户端通过 MCP 新增角色并把用户绑定到该角色上](https://cdn.jsdelivr.net/gh/zhouwf108/ui-sdk-agent@cec477e/snapshots/demo-add-role-user.webp)

**连续 10 次角色筛选，每次间隔 2 秒**（原速播放，约 24 秒）：

![芝麻客户端通过 MCP 连续执行 10 次角色筛选](https://cdn.jsdelivr.net/gh/zhouwf108/ui-sdk-agent@cec477e/snapshots/demo-filter-roles.webp)

## 安装

```sh
pnpm add @ui-sdk-agent/driver @ui-sdk/core
# npm i @ui-sdk-agent/driver @ui-sdk/core
# yarn add @ui-sdk-agent/driver @ui-sdk/core
```

`@ui-sdk/core` 是 peer 依赖（`>=0.1.0-beta.25 <0.2`），随包一起装即可。页面侧只依赖它和 DOM，不依赖 Vue / React。

页面侧子入口（`.`, `./affordances`, `./highlight`, `./confirm`, `./webmcp`, `./gateway`, `./remote`, `./bridge`）发布的是源码，由宿主 bundler 编译；`./mcp` 是给 Node 后端用的协议层，指向预构建产物，用之前先构建一次：

```sh
pnpm --filter @ui-sdk-agent/driver build   # esbuild → dist/node/mcp.mjs
```

**服务端不在包内。** `docs/protocol.md` 是桥与 MCP 的线协议规格；本工程的 [`scripts/server.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/server.mjs)（桥 + 可选 HTTP MCP）与 [`scripts/mcp-stdio.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/mcp-stdio.mjs)（stdio）是一份参考实现，Node 以外的后端照规格实现同一套帧即可。

## 最小用法

```ts
import { createDriver } from "@ui-sdk-agent/driver"

const driver = createDriver({
  // 带 data-agent-confirm 的步骤要人点头，其余放行
  policy: (step) => (step.confirm ? "confirm" : "allow"),
  // 没人能回答时快速失败，而不是等满 5 分钟
  presence: () => !document.hidden,
  // 宿主渲染确认框；包只等一个 Promise<boolean>
  confirm: (request) => askPerson(request.sentence, request.signal),
})

driver.agent.snapshot()                      // 同步：页面上有哪些组件
await driver.agent.query({ text: "姓名" })    // 按文案或列表项查组件
const outcome = await driver.agent.act({
  steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }],
})

outcome.ok          // 整次是否成功
outcome.decisions   // 放行日志：verdict / by / durationMs（expect 不产生记录）
outcome.runId
outcome.hint        // 两次 act 之间没包任务时的提醒

const off = driver.agent.subscribe((change) => {
  console.log(change.source, change.ref, change.key)   // 只有 "agent" 是 agent 改的
})
driver.subscribe((state) => console.log(state.phase))  // idle | busy | waiting | disposed
driver.dispose()
```

不配置 `confirm` 时，需要确认的步骤直接以 `needs-person` 失败，不会弹任何东西。

### act 自己核对结果

`act` 的返回里已经带着「这一步落地了吗」，不需要每一步前先读一遍页面：

- `expect` 只校验不改动，可以放在保存前当守卫：`{ ref: "Jane Doe", action: "expect", args: ["Admin"] }`；它只读，不会触发确认。
- 目标已经是该值时步骤照样成功，并说明「已经是 …」，不是错误。
- 文案与取值同名这类歧义写在 `steps[].warning` 里，失败时还会接在 `error.message` 后面；过 MCP 时随 `page_act` 的结果一起回到模型。

`decisions` 是**放行日志**（谁按什么放行、用了多久），不是 `steps` 的索引表：`expect` 不经过 `allow`，一次「先开列表再选值」也会为同一步多记一条。

所以 `snapshot` / `query` 用在「现在页面上是什么」本身有意义的时候，`wait` 只留给真正的外部异步：弹窗出现、骨架屏消失、保存回写。

## 策略与确认

每一步都走同一条路，站内、桥、MCP、WebMCP 都不能绕（只读的 `expect` 除外，它不到 `allow`）：

1. `onStep`（可选观察点，抛错会被吞掉）
2. `policy` → `allow`（core 的逃生口）→ `deny` 直接失败为 `denied`
3. 需要确认时，`presence()` 为假 → `needs-person`，不调用 `confirm`
4. `confirm()` → `true` 放行；`false` / abort / 超时 → `refused` 或 `timeout`

`policy` 可以是函数，也可以是 `{ classify }`；返回 `"allow" | "confirm" | "deny"` 或 `{ verdict, reason }`：

```ts
createDriver({
  policy: (step, context) => {
    // context: { source, task, present, marked }
    if (context.source !== "embedded") return "confirm"
    return step.confirm ? "confirm" : "allow"
  },
  allow: async (step) => {
    // core 的钩子，在 policy 之后；返回 false 同样按拒绝处理
    console.log("about to run", step.component, step.action)
    return true
  },
})
```

`onStep(step, { source, taskId, index })` 只读，用来打日志或埋点；`index` 从 1 开始。

`act` 的第二个参数可以指定来源，缺省 `embedded`：

```ts
await driver.agent.act({ steps }, { source: "custom" })   // 桥：bridge，MCP：mcp，WebMCP：custom
```

### 谁发的：`humanScope`

面板里本人敲的命令不该再确认，外部调用必须过确认。区别只是「这段调用是人发的」：

```ts
import { createDriver, createHumanScope } from "@ui-sdk-agent/driver"

const human = createHumanScope()
const driver = createDriver({
  policy: (step) => (step.confirm && !human.active ? "confirm" : "allow"),
})

// 面板按钮里
await human.run(() => driver.agent.act({ steps }))
```

用计数而不是布尔：`act` 期间可能有别的调用方嵌套；同步抛错和 Promise 拒绝都会归零。

### 确认队列

`@ui-sdk-agent/driver/confirm` 负责单飞、可中止、卸载收尾、默认不就绪；宿主只把 `pending` 渲染成自己的框：

```ts
import { createConfirmBroker } from "@ui-sdk-agent/driver/confirm"

const broker = createConfirmBroker<{ sentence: string }>()
broker.subscribe((pending) => { pendingState.value = pending })  // null 表示没有在等的
broker.setReady(true)                                           // 确认框挂载后
const ok = await broker.ask({ sentence: "要删除这条吗？" }, signal)

createDriver({
  presence: () => broker.ready,
  confirm: (request) => broker.ask({ sentence: request.sentence }, request.signal),
})
```

`presence` 用 `broker.ready` 时，框没挂载就直接 `needs-person`；如果只把 `ask` 的 `false` 传回去，driver 看到的是 `refused`。

## 任务

一次 `act()` 是一轮 run，有明确的开始和结束。`task` 是外层，可以包住多次 `act`、换页、开弹窗、等人：

```ts
const task = driver.task.begin("添加角色并绑定用户")
await driver.agent.act({ steps: [...] })
driver.task.end()                 // 没开任务时抛 invalid

await driver.task.run("添加角色并绑定用户", async (scope) => {
  await scope.act({ steps: [...] })   // 自动挂到这个任务
  scope.attention("等你确认角色名")    // 只把视觉层切成等待，不结束任务
})
```

- `begin(label?)` 返回 `{ id, label, ageMs, acts }`；`status()` 返回 `{ open, label, depth, ageMs }`。
- 任务可以嵌套；120 秒没有动作会自动结束，防止调用方忘了 `end`。
- 两次 `act` 相隔 30 秒内、又没有包任务时，第二次结果带 `hint`：agent 看不见页面上的灯，这件事必须回到结果里。

## wait

```ts
const hit = await driver.wait({ kind: "appear", ref: "新增用户" })
hit.matched?.ref

await driver.wait({ kind: "value", ref: "邮箱", equals: "a@b.co" }, { timeoutMs: 3000 })
await driver.wait({ kind: "quiet", ms: 200 })
```

7 种条件：`appear` / `disappear` / `value` / `text` / `action` / `change` / `quiet`。选项是 `timeoutMs`（默认 5000）、`intervalMs`（默认 100）、`signal`。超时抛 `DriverError`（`code: "timeout"`），不是返回 `false`；`signal` 取消抛 `refused`。

## 视觉层

### highlight：马上要动的是这一处

```ts
import { createHighlight } from "@ui-sdk-agent/driver/highlight"

const highlight = createHighlight({
  // 包不认识 Vue/React：ref → 元素由宿主提供
  resolve: (target) => document.querySelector(`[data-agent-ref="${target.ref}"]`),
})

const driver = createDriver({
  allow: async (step) => {
    await highlight.mark(step)   // 等画过一帧 + dwell（默认 180ms）再返回
    return true
  },
})

highlight.follow(driver.agent)   // source === "agent" 的变更落地就淡出
```

- 只画 `outline` 和 `position: fixed` 的角标，不参与布局。
- `mark()` 返回是否真的找到并点亮；`markElement(el, text?)` 不需要 resolver；`settle(ref?)` / `clear()` 收尾。
- 角标用 `popover="manual"`，并监听 `toggle` 重新入 top layer，避免被弹窗遮罩盖住。
- 选项：`enabled`、`tone`、`text`（`{verb}` / `{label}` / `{component}` / `{action}`）、`verbs`、`dwellMs`、`watchdogMs`（默认 3000）、`fadeMs`、`scrollIntoView`。
- `watchdogMs` 兜住没产生变更的步骤；换路由时宿主调 `clear()`。`update()` / `setEnabled()` / `raise()` / `destroy()` 可在运行时调用。

### affordances：这个页面正由 agent 操作

```ts
import { createAffordances } from "@ui-sdk-agent/driver/affordances"

const frames = createAffordances({
  badge: { busy: "agent 正在操作此页面" },
  watchTopLayer: true,
})
frames.follow(driver)
```

- 整屏呼吸轮廓 + 角标，`pointer-events: none`、`aria-hidden`，不挡点击、不进无障碍树。
- 在 top layer 里：`watchTopLayer`（默认 `true`）监听 `toggle` / `beforetoggle` 和 `<dialog open>`，新弹层出现时自动抬回最上面；宿主自己接管层序时再关掉。
- 等人确认时不灭，只换成 `waitingTone`（默认琥珀）并显示「等待你确认」。
- `minOnMs` 默认 1500，`idleMs` 默认 1000；任务或一轮 run 还在跑时，闲置计时器不会收灯。
- `update()` / `setEnabled()` / `mount()` / `unmount()` / `raise()`；`follow()` 返回退订函数。

## WebMCP

```ts
import { registerWebMcpTools } from "@ui-sdk-agent/driver/webmcp"

const dispose = registerWebMcpTools(driver.agent, {
  onError: (error, tool) => console.warn(tool, error),
})
```

- 宿主有 `document.modelContext` 才注册（实验特性），不支持时是空操作；测试可以用 `context` 注入假宿主。
- 工具清单来自 core 的 `agentTools`，但 `execute` 走 driver，策略、确认、任务和桥 / MCP 一致。
- 标注：`snapshot` 只读、`act` 有副作用、三者内容都不可信。
- 执行失败按返回形状返回（`act` → `{ ok: false, error }`），不把异常丢给浏览器；单个工具注册被拒不影响其余。
- `dispose()` 或传入的 `signal` 会 abort 交给宿主的 signal。

## 桥与 MCP

两者都只是**协议**：页面侧客户端与工具面在包里，服务端的监听、鉴权、进程生命周期在调用方。
完整帧格式、选页规则、错误码见 [`docs/protocol.md`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/packages/agent-driver/docs/protocol.md)。

### 桥：外部进程 ↔ 页面

页面侧（包内）：

```ts
import { attachBridge } from "@ui-sdk-agent/driver/bridge"

const client = attachBridge(driver, {
  url: "ws://127.0.0.1:5174/__agent",
  token: "…",                                     // 可选，拼到查询串
  methods: ["snapshot", "query", "act", "wait"],   // 可选，缺省全部
  announce: () => ({ url: location.href, title: document.title }),  // SPA 换路由后再报一次
})
client.announce()
client.dispose()
```

宿主侧要做的三件事：

1. 接住 `/__agent` 的 WebSocket，给每个页面分配 id，记下 `ready` 帧里的 `url` / `title`；
2. 按 `target` 选页：id 精确 → URL / 标题子串 → 最后连上的；
3. 用 `id` 配对调用与回包，单次超时要长于确认框的上限。

`GET /agent/status` 与 `POST /agent` 是参考实现额外给的调用面，不属于线协议——同一进程里也可以直接把页面包成 `PageGateway` 调用，省掉一跳 HTTP。

### MCP

包只提供协议层：

```ts
import { createMcpServer } from "@ui-sdk-agent/driver/mcp"

const server = createMcpServer({
  resolvePage: (request) => pages.forSession(request.sessionId),
  authenticate: (request) => idp.verify(request.token),   // actor 或 null
  authorize: (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => auditLog.append(entry),
})

const answer = await server.handle(message, { transport: "stdio", token })
// 通知返回 null；其余返回一条 JSON-RPC 响应
```

传输归后端：stdio 是一行一条 JSON-RPC；HTTP 是 MCP 的 Streamable HTTP（`Mcp-Session-Id`、SSE、状态码）。两者都只做一件事——把请求变成 `McpAuthRequest`，把 `handle()` 的结果写回去。

六个默认工具：`page_snapshot`、`page_query`、`page_act`、`page_observe`、`page_task`、`page_wait`。`initialize` 返回的 `instructions` 第 1 条就是「什么时候先 `page_task`」——这是模型唯一会完整读一段话的地方。

参考实现是仓库里的 [`scripts/server.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/server.mjs)（桥；加 `--mcp` 后在同一端口再挂 `POST /mcp`）和 [`scripts/mcp-stdio.mjs`](https://github.com/zhouwf108/ui-sdk-agent/blob/cec477e/scripts/mcp-stdio.mjs)（stdio，配合不带 `--mcp` 的桥）。跑起来后按地址接入：

| 地址 | 用途 |
| --- | --- |
| `ws://127.0.0.1:5174/__agent` | 页面接入（`attachBridge`） |
| `http://127.0.0.1:5174/agent` | `GET /agent/status`、`POST /agent`（`connectRemotePage`） |
| `http://127.0.0.1:5174/mcp` | MCP over HTTP，`type: "http"` 的客户端直接填这个 |

客户端那侧：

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

跨进程取页面也可以用 `connectRemotePage({ url, token, target, timeoutMs })`，它把桥的 HTTP 面包成同一个 `PageGateway`。

## 错误与状态

```ts
import { isDriverError } from "@ui-sdk-agent/driver"

try {
  await driver.agent.act({ steps })
} catch (error) {
  if (isDriverError(error)) {
    switch (error.code) {
      case "needs-person": /* 换人工 */ break
      case "refused":      /* 人已拒绝，别重试同一步 */ break
      case "timeout":      /* 超时，换策略或问人 */ break
    }
  }
}
```

错误码：`timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`。过桥时序列化成 `{ code, message }`；过 MCP 时 `isError` 为真，`code` 写进返回文本。

`driver.state` 是当前快照，`driver.subscribe(listener)` 推变化：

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

## 入口一览

| 入口 | 内容 |
| --- | --- |
| `.` | `createDriver` / `createHumanScope` / `DriverError` / `isDriverError` / 全部类型 |
| `./contract` | 纯类型（`src/types.ts`），不引入实现 |
| `./affordances` | 整屏轮廓 + 角标 |
| `./highlight` | 逐组件高亮 + 角标 |
| `./webmcp` | 浏览器内置 agent 的工具注册 |
| `./confirm` | 确认队列（UI 归宿主） |
| `./gateway` | 页面内 driver → `PageGateway`（含 200 条变更环形日志） |
| `./remote` | `PageGateway` → HTTP |
| `./bridge` | 浏览器侧 WS 客户端 |
| `./mcp` | MCP 协议层（`createMcpServer` / 六个工具 / `handle`），不含传输 |
