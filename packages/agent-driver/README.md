# @ui-sdk-agent/driver

[English](./README.en.md) · 简体中文

> 给 `@ui-sdk/core` 的页面 agent 加一层与 UI 框架无关的驱动：策略与确认、任务作用域、`wait`、可见反馈，以及桥和 MCP 两种传输。
>
> 它不是模型，也不是 agent 框架，不渲染任何组件。

`@ui-sdk/core` 负责「页面上有什么、怎么改」：`createAgent` 的 `snapshot` / `query` / `act`、变更流，以及 `data-agent-confirm` / `data-agent-hidden` / `data-agent-secret` 三个安全属性。本包负责改之前和改之后的事：

- 这一步准不准（`policy` / `presence` / `confirm` / `allow`）
- 一次用户请求跨多次 `act` 时算不算同一件事（`task`）
- 等异步结果，而不是 `setTimeout` 轮询（`wait`）
- 人怎么看见 agent 在做什么（`highlight` / `affordances`）
- 外部调用方怎么进来（`bridge` / MCP / WebMCP）

框架只出现在宿主侧：包只知道 DOM 和 core。

## 动手看看

两段演示都是芝麻（Zhima）通过 MCP 调用这个包操作真实页面：`page_task` 包住跨页流程，`page_act` 执行动作，每一步先高亮目标组件，整屏轮廓呼吸；需要人确认时轮廓换成等待色，由人点「允许」。

**新增一个角色，再把新用户绑到这个角色上**（跨两个页面、两次确认）：

![芝麻通过 MCP 新增角色并把用户绑定到该角色上](./docs/demo-add-role-user.webp)

**连续 10 次角色筛选，每次间隔 2 秒**（原速播放，约 24 秒）：

![芝麻通过 MCP 连续执行 10 次角色筛选](./docs/demo-filter-roles.webp)

## 安装

```sh
pnpm add @ui-sdk-agent/driver @ui-sdk/core
# npm i @ui-sdk-agent/driver @ui-sdk/core
# yarn add @ui-sdk-agent/driver @ui-sdk/core
```

`@ui-sdk/core` 是 peer 依赖（`>=0.1.0-beta.24 <0.2`），随包一起装即可。页面侧只依赖它和 DOM，不依赖 Vue / React。

只有用到 Node 侧的 `/bridge/server` 时才需要 `ws`（可选 peer）：

```sh
pnpm add ws
```

页面侧子入口（`.`, `./affordances`, `./highlight`, `./confirm`, `./webmcp`, `./gateway`, `./remote`, `./bridge`）发布的是源码，由宿主 bundler 编译；Node 侧入口（`./bridge/server`、`./mcp`、`./mcp/http`）指向预构建产物，直接用 Node 跑之前先构建一次：

```sh
pnpm --filter @ui-sdk-agent/driver build   # esbuild → dist/node/*.mjs
```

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
outcome.decisions   // 每步的裁决：verdict / by / durationMs
outcome.runId
outcome.hint        // 两次 act 之间没包任务时的提醒

const off = driver.agent.subscribe((change) => {
  console.log(change.source, change.ref, change.key)   // 只有 "agent" 是 agent 改的
})
driver.subscribe((state) => console.log(state.phase))  // idle | busy | waiting | disposed
driver.dispose()
```

不配置 `confirm` 时，需要确认的步骤直接以 `needs-person` 失败，不会弹任何东西。

## 策略与确认

每一步都走同一条路，站内、桥、MCP、WebMCP 都不能绕：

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

### 桥：外部进程 ↔ 页面

页面侧：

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

Node 侧：

```ts
import { createBridgeServer } from "@ui-sdk-agent/driver/bridge/server"

const server = createBridgeServer({
  host: "127.0.0.1",
  port: 5174,
  origins: [],              // 空数组 = 不校验，只适合回环
  token: process.env.AGENT_TOKEN,
})
await server.listen()
server.status.pages        // [{ id, url, title, connectedAt, state? }]
await server.close()
```

- `host` / `port` / `origins` 必填，包不读环境变量、不写默认地址——那是启动脚本的事。
- 绑非回环地址却不给 `authenticate`，构造时直接抛错；`Origin` 在 WS 握手和 HTTP 两侧都校验。
- 方法：`snapshot` / `query` / `act` / `observe` / `task` / `wait` / `state`；多页面用 `target` 选（页面 id，或 URL / 标题片段）。
- HTTP 是 `GET /agent/status` 与 `POST /agent`，有 token 时带 `Authorization: Bearer <token>`。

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
  authenticate: (request) => idp.verify(request.token),   // actor 或 null
  authorize: (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => auditLog.append(entry),
})
await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" })

// 本地参考档：stdio + 回环桥；地址、token 由调用方给
runStdioServer({ bridgeUrl: "http://127.0.0.1:5174/agent", token: process.env.AGENT_TOKEN })

// 同一条协议换成 Streamable HTTP：挂到桥自己的 server 上，一个端口同时服务页面和 MCP
const bridge = createBridgeServer({
  host: "127.0.0.1",
  port: 5174,
  origins: ["http://localhost:5173"],
  routes: [
    {
      path: "/mcp",
      handle: createMcpHttpHandler({
        resolvePage: () => bridge.page(),   // 进程内取页面，省掉一跳 HTTP
        authenticate: (request) =>
          request.token === process.env.MCP_TOKEN ? { id: "mcp-client" } : null,
      }).handle,
    },
  ],
})

// 也可以自己占一个端口：协议相同，只是多一个进程
runHttpMcpServer({ host: "127.0.0.1", port: 5175, bridgeUrl: "http://127.0.0.1:5174/agent" })
```

六个默认工具：`page_snapshot`、`page_query`、`page_act`、`page_observe`、`page_task`、`page_wait`。`initialize` 返回的 `instructions` 第 1 条就是「什么时候先 `page_task`」——这是模型唯一会完整读一段话的地方。

HTTP 传输的约定：

- 只有 `POST {path}`；`GET` / `DELETE` 一律 405（无状态模式不提供服务端主动推送流），`OPTIONS` 回 CORS 预检。
- `initialize` 在响应头发 `Mcp-Session-Id`，之后的请求带上它；带了未知 session 回 404。`resolvePage` 拿到的 `request.sessionId` 就是它，可以据此给每个会话分配页面。
- `Accept` 含 `text/event-stream` 时回一条 SSE（`event: message` + `data`）；否则回 JSON。通知（没有 `id`）回 202，无响应体。
- 请求体超过 `maxBodyBytes`（默认 1 MB）回 413；`Content-Type` 不是 `application/json` 回 415；批量数组直接拒绝。
- `createHttpMcpServer` 绑非回环地址必须给 `authenticate`，否则构造时抛错；`createMcpHttpHandler` 不管监听，鉴权由挂载它的 server 负责，两者都会校验 `origins` 并回显 `access-control-allow-origin`。
- 挂到桥上时 `/mcp` 与 `/agent` 共用同一个端口和同一个页面注册表：`routes` 按路径精确匹配，命中后桥不再插手；`bridge.page(target)` 把页面包成 `PageGateway`，`target` 缺省取最后连上的那个。
- 一个进程只挑一个页面；要同时驱动多个页面，起两个实例各给一个 `target`，或自己按 `request.sessionId` 在 `resolvePage` 里选。

客户端那侧填的就是一个 URL：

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

跨进程取页面也可以用 `connectRemotePage({ url, token, target, timeoutMs })`，它把桥包成同一个 `PageGateway`。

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
| `./bridge/server` | Node 侧桥（`ws` + 回环 / Origin / token / 多页面） |
| `./mcp` | MCP 机制 + stdio 入口 |
| `./mcp/http` | MCP over Streamable HTTP（`POST /mcp`、session、SSE、Bearer） |
