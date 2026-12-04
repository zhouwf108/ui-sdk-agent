# @ui-sdk/agent-driver（草案）

> 把 `@ui-sdk/core` 的页面 agent 三原语，补成可落地的「driver 层」：传输、授权策略、人机确认、任务作用域、等待与反馈。
> **状态：接口草案，未实现。** 本文只定义边界，不承诺 API 已冻结。
>
> 仓库内位置：`packages/agent-driver/`（pnpm workspace 成员），开发在 `develop` 分支。

## 它是什么

`@ui-sdk/core` 给了三件事：`createAgent`（snapshot / query / act）、`observe`（变更流 + `elementOf`）、以及 `data-agent-*` 三个安全属性。它刻意不做的是**运维层**——而每个要把页面开放给 agent 的项目，都会把下面这些重写一遍：

- 怎么把页面接到调用方（站内函数调用 / WebSocket / MCP）
- 谁能做什么（策略、确认、拒绝）
- 人怎么看见、怎么插手（等待态、进度、确认框）
- 一次用户请求跨多次 act 时，怎么算「同一件事」

本包就是这四件事的**框架无关实现**。

## 它不是什么

| 不做 | 原因 |
|---|---|
| UI 框架适配（Vue / React / Svelte 组件） | 包内只允许 DOM + Web API；各框架各写 `examples/`。 |
| 用户认证 / 登录 / 令牌签发 | MCP 规范里 authorization 是 optional，且只对 HTTP 传输定义（OAuth 2.1），stdio 明确不走这套、凭据来自环境。身份来源属于宿主。见「安全模型」。 |
| WebMCP 注册 | 实验性 API；需要时由宿主自己调 `document.modelContext.registerTool`。 |
| 任意 JS 求值（`page_eval`） | 它会绕过 `act` 的语义与 `allow`，等于开后门。调试用 CDP，不进包。 |
| 业务语义（用户、角色、租户） | 属于应用。本包只认 `ref / component / action`。 |
| 审计存储、限流实现 | 只发结构化事件，落库与阈值由宿主决定。 |

## 三种接法，一个内核

```
                    ┌─ 站内 agent：直接 driver.agent.act()
createDriver() ─────┼─ 外部 agent：bridge 适配器（WS / HTTP）
                    └─ 外部 agent：mcp 适配器（stdio / HTTP）
```

三者的差别只在传输，**策略、确认、作用域、反馈完全共用**。这也是为什么内核不能以 WebSocket 为中心。

### 1. 站内内嵌 agent

```ts
import { createDriver } from "@ui-sdk/agent-driver"

const driver = createDriver({
  confirm: async (req) => appDialogs.ask(req.sentence),  // 宿主自己渲染
  policy: { classify: (step) => step.action === "press" && step.confirm ? "confirm" : "allow" },
  notify: (state) => ui.setAgentState(state),            // 可选：谁想看谁订阅
})

await driver.agent.act({ steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] })
```

不需要网络、不需要 MCP、不需要额外认证——用的是站点自己的会话。

### 2. 外部 agent（MCP）

宿主侧：

```ts
import { createMcpServer, runStdioServer } from "@ui-sdk/agent-driver/mcp"

// 本地参考档：stdio + loopback + 共享 token，走的是同一套 hook，不是旁路
runStdioServer({ token: process.env.AGENT_TOKEN })

// 生产档：接自家身份
createMcpServer({
  resolveDriver: (req) => pages.forSession(req.sessionId),
  authenticate: async (req) => idp.verify(req.token),      // 返回 actor 或 null
  authorize: async (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => store.append(entry),
  tools: [...defaultTools, pageExport],                    // 可增删改
})
```

### 3. 自研通道

`bridge` 只是协议参考实现；协议本身（`{ id, method, args }` / `{ id, ok, result | error }`）在 `types.ts` 里是公开类型，可以自己实现传输。

## 包结构

```
@ui-sdk/agent-driver/
├── .               createDriver：策略组合、run/task、wait、状态流
├── ./contract      ConfirmRequest / DriverState / 错误码（纯类型与契约）
├── ./affordances   视觉层：呼吸轮廓 + 角标（纯 DOM + CSS 变量，可关、可换色、可改文案）
├── ./bridge        浏览器侧 WS 客户端 + Node 侧服务端（Origin / token / target）
└── ./mcp           MCP 机制 + 钩子 + 一个参考 stdio 入口
```

依赖：

- `peerDependencies`: `@ui-sdk/core >= 0.1.0-beta.24 < 0.2`（只用 `/agent` 与 `/observe`）
- 页面侧运行时依赖：**0**
- `/bridge` 服务端：`ws`（可选 peer）
- `/mcp`：仅 Node 内置
- **没有任何 UI 框架依赖**

对 core 的引用收敛在 `src/core-adapter.ts` 一个文件，core 升级时只改这里。

### 类型草案

[`src/types.ts`](./src/types.ts) 是可编译的签名草案（无实现，`tsc --strict` 通过）。它回答三个问题：

- 哪些概念必须由本包定义（`Driver` / `TaskControl` / `WaitCondition` / `DriverErrorCode`）
- 哪些只是引用 core 的形状（`AgentStep` / `AgentComponent` / `ObservedChange`，全部用 `ReturnType` 派生，不抄写）
- 宿主必须提供什么（`confirm` / `presence` / `policy` / `authenticate` / `authorize`）

刻意留白：`page_eval`、UI 组件、登录、审计存储都不在类型里 —— 接口上没有位置，实现时就不容易被顺手加回来。

## 安全模型

三道闸门，缺一不可，且**全部 fail closed**：

1. **语义闸门**：`allow(step)`（core 提供）——本包负责把它和策略表、presence、去重组合起来。
2. **策略闸门**：`policy.classify(step) → allow | confirm | deny`。`deny` 直接抛 `denied`，不进入确认流程；`confirm` 交给宿主渲染的 `confirm()`。
3. **身份闸门**（仅外部通道）：`authenticate` / `authorize`。**绑定非回环地址且未配置 `authenticate` → 拒绝启动**，不是「默认放行 + 文档提醒」。

身份为什么不归我们：

- **stdio**：进程即身份，信任边界是机器 + 启动它的客户端；凭据从环境变量来。规范明确说不走 OAuth。
- **HTTP**：规范要求（若启用）走 OAuth 2.1；2025-06-18 起 MCP server 只需**指向既有授权服务器**，不必自己当 AS。
- 所以本包的角色是 **resource server 的接缝**：验证宿主给出的 actor，而不是发明登录。

## 扩展点

| 钩子 | 用途 |
|---|---|
| `allow` / `policy` | 谁能做什么；读放行、写确认、删拒绝 |
| `confirm` | 宿主渲染确认 UI；收到 `signal` 用于超时/取消收尾 |
| `presence` | 无人在场时快速失败（`needs-person`），而不是等满 5 分钟 |
| `notify` / `subscribe` | 状态流：running / waiting / task / progress |
| `onError` | 统一错误出口（含 `code`，便于 agent 决策） |
| `tools` | 增删改 MCP 工具面 |
| `instructions` | 覆写交给模型的会话说明 |
| `audit` | 结构化审计事件 |
| `affordances` | 视觉层：`enabled` 开关、`tone` / `waitingTone` 换色、`badge` 改文案、`minOnMs` / `idleMs` 调时长；`update()` 可运行时热改 |

## 最小可用面（v0.1 目标）

1. `createDriver`：策略组合 + run/task 作用域 + 状态流
2. `wait`：等 ref 出现/消失、值相等、文本出现、动作变为可用、指定变更发生、页面安静下来
3. `bridge`：页面客户端 + 服务端（loopback / Origin / token / 多页面 target / 请求超时）
4. `mcp`：6 个基础工具（含 `page_wait`）+ 3 个身份钩子 + 参考 stdio 入口
5. `affordances`：呼吸轮廓 + 角标；默认开、可关，颜色 / 角标文案 / 时长可配
6. 错误码统一：`timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`

暂不进 v0.1：审计存储、配额、多 agent 并发隔离、`examples/`。

## 与 core 的版本关系

- `peerDependencies` 给上下界（`>=0.1.0-beta.24 <0.2`），beta 期只用**已 @stable 标注**的符号。
- `core-adapter.ts` 内做能力探测：缺 `elementOf` 等可选能力时降级，不直接崩。
- 破坏性变更走 major；core 的小版本升级只允许改 `core-adapter.ts`。

## 示例与文档

- 示例目录：`examples/vanilla`、`examples/vue`、`examples/react`（**不发布、不参与构建**）
- 威胁模型单列一节：谁能连、能连到什么、默认拒绝什么
- 不写「开箱即用的登录」——第一条就说明认证归属宿主

## 已定（2026-12-04）

1. **包名**：`@ui-sdk/agent-driver`。两词，语义是「给 agent 用的驱动层」，和 `createAgent` / `agent.act` 是同一套词汇；`page-driver` 容易和浏览器驱动混淆，`agent-page-driver` 太长且读起来像「agent 页面的驱动」。⚠️ 发布前提是拥有 `@ui-sdk` scope 的发布权限——该 scope 目前被 ui-sdk 官方包占用，没有就只能走私有 registry 或换 scope，不影响本地开发。
2. **`wait` 进 v0.1**。它是省 token 最直接的一项，也让 agent 不必自己写轮询。
3. **`affordances` 随包**。默认开启，`enabled: false` 可整个关掉；颜色（`tone` / `waitingTone`）、角标文案（`badge`）、时长（`minOnMs` / `idleMs`）都可配，`update()` 支持运行时热改。
