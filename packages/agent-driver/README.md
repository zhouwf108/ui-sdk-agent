# @ui-sdk-agent/driver

> 给 `@ui-sdk/core` 的页面 agent 补上「driver 层」：策略、人机确认、任务作用域、等待、可见反馈，以及桥与 MCP 两种传输。
> 版本 `0.1.0-alpha.0`，包内**不含任何 UI 框架**。

包名用 `@ui-sdk-agent` scope：`@ui-sdk` 是 ui-sdk 官方的 scope，没有发布权限时不能占用自己的包名在上面。

## 它解决什么

`@ui-sdk/core` 给了三件事：`createAgent`（snapshot / query / act）、变更流、以及 `data-agent-*` 三个安全属性。它刻意不做运维层。每个把页面开放给 agent 的项目，都会重写下面这四件事：

- 谁在调、允许做什么（策略 / 确认 / 拒绝 / 无人值守时怎么办）
- 一次用户请求跨多次 `act` 时，怎么算「同一件事」
- 等异步结果时，怎么不写成 `setTimeout` + 轮询
- 人在页面上怎么看见 agent 正在做什么

本包就是这四件事的实现，传输只是适配器。

## 安装

```sh
pnpm add @ui-sdk-agent/driver
# peer：@ui-sdk/core >= 0.1.0-beta.24 < 0.2
```

页面侧入口直接吃源码（`exports` 指向 `src/*.ts`，由宿主 bundler 编译）；Node 侧的桥服务端与 MCP 入口需要先构建：

```sh
pnpm -C packages/agent-driver build   # esbuild → dist/node/*.mjs
```

## 三种接法，一个内核

```
                    ┌─ 站内 agent：driver.agent.act()
createDriver() ─────┼─ 外部 agent：/bridge（WS + HTTP）
                    └─ 外部 agent：/mcp（stdio，或自己的 HTTP 传输）
```

策略、确认、任务、等待、状态流完全共用；差别只在事件从哪来。

### 1. 站内

```ts
import { createDriver } from "@ui-sdk-agent/driver"

const driver = createDriver({
  policy: (step) => (step.confirm ? "confirm" : "allow"),
  confirm: (request) => appDialogs.ask(request.sentence, request.signal),  // 渲染归宿主
  presence: () => document.visibilityState === "visible",
  allow: async (step) => {
    await highlight(step)   // 改之前先让人看见
    return true
  },
})

await driver.agent.act({ steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] })
```

`confirm` 是回调不是组件；包不渲染确认框，只负责「问、等、收尾」。`confirm` 收到
`signal`，调用方超时或取消时 abort，宿主要据此关掉自己的框。

### 2. 桥（外部调用方 → 页面）

页面侧：

```ts
import { attachBridge } from "@ui-sdk-agent/driver/bridge"

const client = attachBridge(driver, {
  url: "ws://127.0.0.1:5174/__agent",
  announce: () => ({ url: location.href, title: document.title }), // SPA 换路由后再报一次
})
```

Node 侧（地址、端口、允许的来源都由调用方给）：

```ts
import { createBridgeServer } from "@ui-sdk-agent/driver/bridge/server"

const server = createBridgeServer({
  host: "127.0.0.1",
  port: 5174,
  origins: ["http://localhost:5173"],
  token: process.env.AGENT_TOKEN,
})
await server.listen()
```

包不替你选地址：`host` / `port` / `origins` 都是必填；默认值、环境变量属于启动脚本
（本仓库的 `bridge/server.mjs` 负责那部分）。

然后任何能发 HTTP 的进程都可以：

```sh
curl -s localhost:5174/agent/status
curl -s -X POST localhost:5174/agent -H 'Content-Type: application/json' \
  -d '{"method":"snapshot"}'
```

方法：`snapshot` / `query` / `act` / `observe` / `task` / `wait` / `state`。
多个页面用 `"target": "page-2"`（或 URL / 标题片段）挑。

### 3. MCP

```ts
import { createMcpServer, runStdioServer } from "@ui-sdk-agent/driver/mcp"

// 本地参考档：stdio；桥地址与 token 由调用方传入（包不读环境变量）
runStdioServer({
  bridgeUrl: "http://127.0.0.1:5174/agent",
  token: process.env.AGENT_TOKEN,
})

// 生产：接自家身份
createMcpServer({
  resolvePage: (request) => pages.forSession(request.sessionId),
  authenticate: async (request) => idp.verify(request.token),  // actor 或 null
  authorize: (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => store.append(entry),
})
```

六个默认工具：`page_snapshot`、`page_query`、`page_act`、`page_observe`、`page_task`、`page_wait`。
`initialize.instructions` 的第一条就是「什么时候该 `page_task {op:"begin"}`」——
agent 决定怎么用工具之前，唯一会完整读一段话的地方就是这里。

进程外用 `connectRemotePage({ url, token, target })` 把桥包成同样的 `PageGateway`。

## 包结构

```
@ui-sdk-agent/driver
├── .                createDriver / createHumanScope / DriverError / 全部类型
├── ./contract       纯类型入口（不引入实现）
├── ./affordances    视觉层①：整屏呼吸轮廓 + 角标（纯 DOM）
├── ./highlight      视觉层②：逐组件高亮 + 跟走角标（ref 由宿主解析）
├── ./webmcp         浏览器内置 agent 的 registerTool 适配（纯 DOM）
├── ./confirm        确认队列内核（单飞 / 可中止 / 卸载收尾，UI 归宿主）
├── ./gateway        页面内 driver → PageGateway（含变更环形日志）
├── ./remote         PageGateway → HTTP
├── ./bridge         浏览器侧 WS 客户端
├── ./bridge/server  Node 侧桥服务端（回环 / Origin / token / 多页面）
└── ./mcp            MCP 机制 + stdio 入口
```

依赖：`peerDependencies` 只有 `@ui-sdk/core`；`ws` 是 `/bridge/server` 的可选 peer；
`/mcp` 只用 Node 内置模块。对 core 的引用收敛在 `src/core-adapter.ts`。

## 策略与确认的顺序

每一步都走同一条路，任何入口都不能绕：

0. `onStep`（可选）：只读观察点，日志 / 埋点；抛错被吞掉
1. `policy` → `allow`（core 的逃生口）/ `deny` → 直接 `denied`，不进入确认
2. `presence()` 为假 → `needs-person`，**不弹任何东西**，也不占满 5 分钟
3. `confirm()` → 人答 `true` 放行；`false` / Esc / abort / 超时 → `refused` 或 `timeout`
4. 每次裁决写进 `ActOutcome.decisions`，带时长和 `by: "policy" | "person"`

错误码是结构化的：`timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`。
agent 需要据此决策（重试、换目标、问人），字符串匹配做不到。

### 谁发的：`humanScope`

面板里本人敲的命令不该再弹一次确认，而 MCP / 桥 / 浏览器 agent 必须过确认。区别只在
「这一段调用是人发的」，所以包给一个与框架无关的计数器：

```ts
import { createHumanScope } from "@ui-sdk-agent/driver"

const human = createHumanScope()

createDriver({
  // 人自己发的就放行，其余照常确认
  policy: (step) => (step.confirm && !human.active ? "confirm" : "allow"),
})

// 面板按钮里
await human.run(() => agent.act({ steps }))
```

计数而不是布尔：act 期间可能有别的调用方嵌套。同步抛错与 Promise 拒绝都会归零，
否则 `active` 会永久为真、之后所有人都绕过确认。

### 每一步的观察点：`onStep`

```ts
createDriver({
  onStep: (step, { source, taskId, index }) => {
    if (import.meta.env.DEV) console.debug(source, index, step.component, step.action)
  },
})
```

在策略与高亮之前调用，只读；抛出的异常会被吞掉，不改变这一步的裁决。
日志、埋点、外部进度条放这里，不要塞进 `allow`（`allow` 的返回值决定这一步是否执行）。

## 任务与提示

- 一次 `act()` 是一轮 run，有明确的开头和结尾（不靠「看起来安静了」去猜）。
- `task` 是外层，可以包住多次 `act`、换页、开弹窗、等人；`driver.task.begin(label)` /
  `end()` / `status()`，或 `task.run(label, body)` 保证收尾。
- 120 秒没有动作自动结束，防调用方忘了 `end`。
- 两次 `act` 相隔 30 秒内又没包任务时，结果里带 `hint`——agent 看不见页面上的灯，
  所以「灯灭过」这件事必须回到结果里。

## 视觉层（affordances）

```ts
import { createAffordances } from "@ui-sdk-agent/driver/affordances"

const frames = createAffordances({ tone: "var(--brand)", badge: { busy: "agent 操作中" } })
frames.follow(driver)
```

- 整屏一圈柔光 + 角标，`pointer-events: none`、`aria-hidden`，不挡点击、不进无障碍树。
- **在 top layer 里**：ui-sdk 的弹层是 `popover="manual"` + `showPopover()`，普通 z-index
  压不过；本层用同一招，并自动跟着层序走：监听 `toggle` / `beforetoggle`（捕获阶段），
  再用 `MutationObserver` 看 `dialog[open]`——原生 `<dialog>.showModal()` 有的引擎不派发
  `toggle`，而 `open` 属性一定会变。抬升放在微任务里，赶在绘制之前，遮罩铺上来时轮廓
  已经在上面了。宿主不必在每个弹窗后面手动调 `raise()`；只有自己接管层序时用
  `watchTopLayer: false` 关掉。
- **抹平 `[popover]` 的 UA 默认外观**：浏览器会给它 `margin: auto`、`fit-content`、
  `border`、`padding`，不清掉的话 `inset: 0` 会缩成角标周围的一小块——看起来就像
  「轮廓没了」。
- 等人确认时**不灭，只换色**（`waitingTone`）。灯灭会让人以为 agent 走了。
- 最短点亮 1500ms：三两步的操作原本不到一秒，没下限就像什么都没发生。
- 默认开启；`setEnabled(false)` 整层关掉，`update()` 运行时热改颜色 / 文案 / 时长。

## 视觉层（highlight）

`affordances` 说的是「这个页面正由 agent 操作」，highlight 说的是「**马上要动的是这一处**」。

```ts
import { createHighlight } from "@ui-sdk-agent/driver/highlight"

const highlight = createHighlight({
  // 包不认识 Vue/React，唯一需要宿主补的就是这一行：
  resolve: (target) => document.querySelector(`[data-agent-ref="${target.ref}"]`),
})

// allow 里：先亮，再改
allow: async (step) => highlight.mark(step)

// 变更流里：改动落地就收
highlight.follow(driver.agent)
```

- 只画 `outline` + 一个 `position: fixed` 的角标，不参与布局，不会把界面挤动。
- 角标同样是 `popover="manual"`：不进 top layer 就会被弹窗遮罩压住；同样监听
  `toggle` 把自己重新抬高。
- `mark()` 等到「画过一帧 + `dwellMs`（默认 180ms）」才返回，所以 `allow` await 它之后
  再做改动，人看到的一定是「先亮，后变」。
- `settle()` 由任何 `source === "agent"` 的变更触发：点「创建」导致弹窗关闭时，变更
  落在弹窗上而不是按钮上，所以不按 ref 逐个匹配。
- 兜底：`watchdogMs`（默认 3s）收掉失败/被拒、什么都没改的步骤；换路由时 `clear()`。
- 皮肤可换：`tone`（默认落到宿主的 `--agent-highlight`）、`text` 模板
  （`{verb}` / `{label}` / `{component}` / `{action}`）、`verbs`、`fadeMs`。
- 与 affordances 一样：`pointer-events: none`、`aria-hidden`，不挡点击、不进无障碍树、
  不进 `snapshot`。
- 两者互相独立，可以只开一个；也可以都关掉，只用状态流自己画。

## 浏览器内置 agent（WebMCP）

```ts
import { registerWebMcpTools } from "@ui-sdk-agent/driver/webmcp"

const dispose = registerWebMcpTools(agent, { onError: (e, tool) => log.warn(tool, e) })
```

- 有 `document.modelContext` 才注册，没有就静默返回空操作——实验特性不能要求宿主先探测。
- 不走 core 的 `registerTools`：它用 WeakMap 按 agent 对象查 `allow`，而驱动层的 agent 是
  包装对象，查表落空后每次调用都变成一条没有信息的错误。这里用同一份 `agentTools` 自己注册，
  执行面直接走 driver，策略 / 确认 / 任务作用域与桥、MCP 完全一致。
- 错误按返回形状给出（`act` → `{ ok:false, error }`）：抛出去的异常到浏览器 agent 那里只剩
  一句无内容的话。单个工具被拒不影响其余注册。
- `snapshot` 标只读、`act` 标有副作用、三者都标内容不可信（页面文本可能来自用户）。
- `dispose()` 或传入的 `signal` 都会 abort 交给宿主的 signal。

## 确认队列（confirm）

```ts
import { createConfirmBroker } from "@ui-sdk-agent/driver/confirm"

const broker = createConfirmBroker<{ sentence: string }>()
broker.subscribe((pending) => { state.value = pending })  // 宿主把它接到组件上
broker.setReady(true)                                     // 确认框挂载后
const ok = await broker.ask({ sentence: "要删除这条吗？" }, signal)
```

四条规则收进包，宿主不必各写一遍：

1. **单飞**：同时只有一个问题在等，并发进来的直接 `false`，否则答案会落到别人身上。
2. **可中止**：调用方 abort（超时 / 取消）按拒绝收尾，不留悬空对话框。
3. **卸载即收尾**：`setReady(false)` 会 resolve 正在等的 Promise，调用方立刻拿到结果，
   而不是挂到自己的 5 分钟超时。
4. **默认不就绪**（fail closed）：没人能回答时 `ask` 立刻 `false`，driver 据此判 `needs-person`。

包只提供回调与状态，不渲染任何东西；`subscribe` 返回退订函数，`reset()` 供测试清场。

## 安全模型

三道闸门，全部 fail closed：

1. **策略**：`policy` 的 `deny` 不进入确认，直接失败。
2. **人**：`presence` 为假快速失败；`confirm` 没有宿主就按拒绝收尾。
3. **身份**（仅外部通道）：桥绑定非回环地址且没有 `authenticate` → **构造时直接抛错**；
   MCP 的 `authenticate` 返回 `null` → 工具调用失败。

身份为什么不在包里：stdio 的凭据来自环境；HTTP 的 OAuth 属于宿主与既有授权服务器。
本包只做 resource server 的接缝——验证宿主给出的 actor，不发明登录。

## v0.1 的范围

已实现：`createDriver`（含 `onStep` 观察点）、`createHumanScope`、`wait`（7 种条件）、`bridge`（客户端 + 服务端）、`mcp`（6 个工具 +
钩子 + stdio）、`connectRemotePage`、`affordances`、`highlight`、`webmcp`、`confirm`。

暂不做：审计存储、配额、多 agent 并发隔离、任意 JS 求值（`page_eval`）——最后一项会绕过
`act` 的语义与 `allow`，等于开后门；调试用浏览器 DevTools，不进包。
