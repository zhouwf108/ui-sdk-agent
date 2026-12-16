# 线协议

这份文档是**契约**：`@ui-sdk-agent/driver` 只定义页面侧客户端、MCP 协议层和这些消息形状，
服务端（桥、stdio、HTTP）由调用方的后端实现。本工程的 `scripts/server.mjs` 与
`scripts/mcp-stdio.mjs` 是一份参考实现，不是唯一实现。

三样东西各自独立：

| 段 | 谁对谁 | 传输 |
| --- | --- | --- |
| 1. 页面 ↔ 桥 | 浏览器里的 driver ↔ 宿主后端 | WebSocket |
| 2. 调用方 → 桥 | 任意后端 / 脚本 → 宿主后端 | HTTP |
| 3. 模型客户端 → 宿主 | MCP 客户端 → 宿主后端 | stdio 或 HTTP（MCP 规范） |

---

## 1. 页面 ↔ 桥（WebSocket）

页面侧由本包的 `attachBridge()` 实现，宿主只要按下面的帧收发即可。

**连接**：`ws(s)://host:port/__agent`。要求 token 时带在查询串上（`?token=…`）；
`Origin` 不在允许列表就拒绝升级（403），路径不对 404，token 不对 401。

**页面 → 宿主**，两种帧：

```jsonc
// 连上时先发一条，SPA 换路由后再发一次（不重连）
{ "type": "ready", "url": "http://localhost:5173/users", "title": "用户管理" }

// 可选：页面状态变化
{ "type": "state", "state": { "phase": "idle", "task": null, "depth": 0,
                              "run": null, "waiting": null, "revision": 0 } }
```

**宿主 → 页面**：一条调用一帧，`id` 由宿主生成，页面原样带回。

```jsonc
{ "id": 7, "method": "snapshot", "args": {} }
```

**页面 → 宿主（回包）**，二选一：

```jsonc
{ "id": 7, "ok": true, "result": [ /* … */ ] }
{ "id": 7, "ok": false, "error": { "code": "refused", "message": "人拒绝了这一步" } }
```

### 方法

| method | args | result |
| --- | --- | --- |
| `snapshot` | `{}` | 组件数组：`ref` / `component` / `label` / `actions` / 当前值 |
| `query` | `{ text?, within?, kind?, closed?, from? }` | 组件或列表选项 |
| `act` | `{ steps: [{ ref, action, args? }], options?: { source?, task? } }` | `{ ok, steps, runId, decisions, values?, error? }` |
| `observe` | `{ clear?: boolean }` | 变更数组，`source` 区分 `agent` / `person` / `user` / `init` |
| `task` | `{ op: "begin" \| "end" \| "status", label? }` | `{ open, label, depth, ageMs }` |
| `wait` | `{ condition, options?: { timeoutMs?, intervalMs? } }` | `{ condition, elapsedMs, matched, state }` |
| `state` | `{}` | 上面那份 `state` |

- `act` 的 `ok:false` 表示**页面拒绝了某一步**，不是协议失败；宿主应原样把 `error` 带回。
- `act` 的 `decisions[]` 是**放行日志**：`{ step, ref, component, action, verdict, reason?, by, durationMs }`，
  一条 `allow` 一条记录。`expect` 不经过 `allow`，一次「先开列表再选值」也会为同一步多记一条，所以它
  不是 `steps` 的索引表。core 的提醒（如「文案与取值同名」）在 `steps[].warning`，失败时并进 `error.message`。
- `expect` 只读：它不改页面，也不经过 `allow`（所以不会要人确认），宿主不该把它当成写操作。
- `wait` 超时是错误（`code: "timeout"`），不是 `false`。
- 同一页面上的调用**串行**执行（driver 内部 `inTurn`），宿主不需要额外加锁。

### 页面身份与 `target`

页面自己不知道自己的 id；宿主在连接建立时分配（参考实现用递增的 `page-1`、`page-2`…）。
`target` 的匹配规则，调用方与宿主必须一致：

1. 精确命中 id；
2. 否则在 URL 与标题里做**大小写不敏感的子串**匹配；
3. 都没给 `target` 时取**最后连上**的那一页。

页面断开后 id 失效；刷新页面等于断开重连，id 会变。

### 错误码

`timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`。
含义见 `packages/agent-driver/src/types.ts` 的 `DriverErrorCode`。宿主必须原样透传，
不要改写成一句话——调用方靠它决定「换策略」还是「问人」。

### 超时

单次调用默认 320 秒，必须**长于**确认框的最长等待（5 分钟）里的单步上限。
超时对宿主来说是失败，对页面来说那次调用仍可能完成——所以超时后不要自动重试写操作。

---

## 2. 调用方 → 桥（HTTP）

| 路由 | 语义 |
| --- | --- |
| `GET /agent/status` | `{ connected, pages: [{ id, url, title, connectedAt, state? }], token: "required" \| "off", origins }` |
| `POST /agent` | 一次调用，body 见下 |

```jsonc
// 请求
{ "method": "act", "args": { "steps": [ … ] }, "target": "users" }

// 成功
{ "ok": true, "page": "page-3", "result": { … } }

// 页面拒绝 / 失败
{ "ok": false, "page": "page-3", "error": { "code": "refused", "message": "…" } }
```

HTTP 层：没有页面 → 503；token 不对 → 401；来源不允许 → 403；请求体超过 1 MB → 413；
`method` 缺失 → 400。桥自己有 token 时用 `Authorization: Bearer …`。

> 这条 HTTP 不是 MCP，是宿主自己的简化协议。真正的 MCP 客户端走第 3 段。

---

## 3. 模型客户端 → 宿主（MCP）

包提供的是协议层，不是服务：

```ts
import { createMcpServer } from "@ui-sdk-agent/driver/mcp"

const server = createMcpServer({
  resolvePage: (request) => pages.forSession(request.sessionId),
  authenticate: (request) => idp.verify(request.token),   // McpActor | null
  authorize: (actor, tool, args) => acl.can(actor, tool, args),
  audit: (entry) => auditLog.append(entry),
})

const answer = await server.handle(message, { transport: "http", token, sessionId })
// 通知返回 null；其余返回一条 JSON-RPC 响应
```

`McpAuthRequest` 的三个字段是宿主填的：`transport`（`"stdio"` / `"http"`）、`token`、
`headers`、`sessionId`。**传输层负责**：读一条消息、发一条响应、发 `Mcp-Session-Id`、
按 `Accept` 决定 JSON 还是 SSE、把连接层的错误变成 HTTP 状态码。

### 工具面

六个工具固定，`tools/list` 与 `initialize` 的 `instructions` 都由协议层给出：

| 工具 | 说明 |
| --- | --- |
| `page_snapshot` | 读页面组件 |
| `page_query` | 按条件查组件 / 选项 |
| `page_act` | 执行动作（`source: "mcp"`），返回 `ok` / 每步结果 / 策略裁决 |
| `page_observe` | 读变更，`clear` 支持增量 |
| `page_task` | `begin` / `end` / `status`，把多次 act 标成同一件事 |
| `page_wait` | 七种等待条件，超时是错误 |

**`instructions` 的第一条必须保留**（跨页流程先 `page_task begin`）。它是模型唯一
会完整读一段话的地方，也是「agent 自己会用 task」的唯一来源；宿主改它等于改行为。

### 结果形状

工具成功与失败都走 JSON-RPC 的 `result`，用 `isError` 区分：

```jsonc
{ "jsonrpc": "2.0", "id": 3,
  "result": { "isError": false, "content": [{ "type": "text", "text": "[{…}]" }] } }
```

`text` 是结果的 JSON 字符串；失败时文本末尾带 `（code: refused）` 这类后缀。
未知方法回 `-32601`，未知工具回 `-32602`，认证阶段的硬错误回 `-32001`。

### 两种传输的参考参数

- **stdio**：一行一条 JSON-RPC，stdout 只写协议，诊断走 stderr。
- **HTTP（Streamable HTTP）**：`POST {path}`，`initialize` 回 `Mcp-Session-Id`，
  未知 session 回 404，`GET` / `DELETE` 回 405（不做服务端主动推送），
  `Accept: text/event-stream` 时回一条 `event: message` + `data`，通知回 202。

以上行为在 `scripts/server.mjs`（HTTP）与 `scripts/mcp-stdio.mjs`（stdio）里实现，
可以当作跨语言移植的对照。

---

## 兼容

- 本文件对应的包版本是 `0.1.0-alpha.0`；帧与错误码的破坏性改动会升 minor。
- 新增 `method` / 新增字段是兼容的：页面遇到不认识的 method 回 `code: "invalid"`，
  不会崩溃；宿主遇到不认识的 `source` 值应当忽略而不是报错。
