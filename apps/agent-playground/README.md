# agent playground

一个用来**真实感受** `@ui-sdk-a2ui/*` + `@a2ui/agent` 的试验台：左边说话，模型在对话里生成 A2UI，
浏览器用本仓库的组件渲染，你在界面上的操作再回到服务端，模型原地改数据模型。

它不是 A2UI 的示例页（那些在 `apps/a2ui-*-demo`），而是一个**通用的 agent 能力入口**：
外壳（导航 + 模型条 + 运行记录 + 检查器）是通用的，具体能力以"场景"插进去。
现在只有 `a2ui-chat` 一个场景，`Driver 桥接`（`@ui-sdk-agent/driver`）留了位置，下一轮接。

## 跑起来

```bash
pnpm dev:agent          # 后端 5181 + 前端 5180，串行起（后端健康检查通过才起前端）
pnpm dev:agent:server   # 只起后端
pnpm build:agent        # vue-tsc + vite build
pnpm test:agent         # 16 条自测（服务端管线 6 + agent 函数 5 + 前端闭环 5）
```

两个端口都得空着。起之前 `scripts/dev.mjs` 会先探端口，被占时直接说清楚再退出
（最常见成因：上次的 dev 进程没退干净）。用别的端口：`AGENT_PLAYGROUND_PORT=5182`。

`.env.local` 配真实模型（这个文件被根 `.gitignore` 的 `*.local` 忽略，不要提交）：

```dotenv
AGENT_LLM_BASE_URL=https://…/compatible-mode/v1
AGENT_LLM_API_KEY=sk-…
AGENT_LLM_MODELS=qwen4-max,glm-5.4,kimi-k3.1-pro
```

没有 key 时**自动降级到脚本模型**：输出形态和真模型一样（散文 + `<a2ui-json>` 块），
所以整条链路在离线、CI、截图时都能跑，结果还确定。前端下拉里的模型列表来自 `/api/health`，
`AGENT_LLM_MODELS` 的第一项是默认值。

## 样式从哪来：Tailwind + ui-sdk 部件

`@ui-sdk/vue` 的部件是 **unstyled** 的（官方 installation 文档：components are unstyled, style them
with your app's CSS or Tailwind CSS）。所以试验台的外壳全部用 Tailwind 写，控件本身用 ui-sdk 的部件
（`Button` / `Textarea` / `Select`），样式钩子统一是它们渲染出的 `data-slot`。

`src/style.css` 的头三行是**顺序敏感**的：

```css
@import "@ui-sdk/core/layer.css";
@import "tailwindcss";
@import "@ui-sdk/core/web.css" layer(components);
```

- `layer.css` 先声明 `ui-sdk` 层 —— 关闭的弹层要隐藏这类**行为样式**，少了会露馅；
- `web.css` 是 ui-sdk 自带的默认皮肤，只给 A2UI 渲染出来的那批部件用（surface 里的 `TextField` /
  `Button` / `DateTimeInput`）。放进 `layer(components)` 之后，**Tailwind 的 utilities 压得住它**，
  外壳不需要 `!important`；而 `--ui-radius` 这类 token 仍然影响 surface 内部（这里和六个 demo 一样
  覆盖成 `0.6rem`）；
- 顺序是 `theme → base → components → utilities`。调换后要么构件样式盖住工具类，要么反过来
  `web.css` 的默认皮肤失效。

有一条容易踩的分界线：**`color-scheme` 和 `--ui-radius` 必须写在层外**（`src/style.css` 里那个
顶层 `:root`）。`web.css` 自己声明了 `color-scheme: light dark` 和 `--ui-radius: 0`，而它整体在
`layer(components)` 里；层里的声明压不过层外的，但会压过 `@layer base`（components 在 base 之后）。
写进 base 的后果是：浅色系统下看着正常，一换深色系统，`light-dark()` 全部取深色值，页面里的组件
直接变成 dark 模式，输入框圆角也回到直角。`src/app/theme.test.ts` 会检查这一点。

只有两段样式不在 Tailwind 里：打字机光标的闪烁与「正在生成」三个点的节奏（`src/style.css` 里的
`@keyframes`），这两个节奏是实测调出来的，Tailwind 自带的 `animate-*` 对不上。

### 为什么外壳也用 ui-sdk 的部件

不是审美原因：只有真实部件才会进 `createAgent().snapshot()`。模型选择、新对话、场景切换、
运行记录的每一行、输入框与发送按钮，都是 driver 看得见、能操作的目标 —— 这是「让 agent 操作
试验台本身」的前置条件。`src/app/shell.test.ts` 钉住了这一点：有人把手写 `<button>` 加回来，
它先亮。

## 一条消息的旅程

| 阶段 | 谁提供 | 在哪 |
| --- | --- | --- |
| 能力声明（`supportedCatalogIds` + 只内联自建 catalog） | `@ui-sdk-a2ui/vue` 的 `store.getRendererCapabilities()` | `src/scenarios/a2ui-chat/chat.ts` |
| catalog 协商 | `@a2ui/agent` 的 `readRendererCapabilities` / `resolveCatalogs` | `server/catalogs.mjs` |
| 提示词（catalog schema → 系统提示） | `@a2ui/agent` 的 `A2uiRequestProcessor.promptSnippet` | `server/turn.mjs` |
| 模型调用（只要原始文本） | 本目录 `server/model.mjs`（OpenAI 兼容 SSE / 脚本模型） | 同上 |
| 流式解析 + 逐条校验 | `@a2ui/agent` 的 `openStream()`（`<a2ui-json>` → 消息） | 同上 |
| 下发浏览器 | 本目录手写 SSE（`meta` / `part` / `progress` / `done`） | `server/index.mjs` |
| 渲染 | `@ui-sdk-a2ui/vue` 的 `<A2uiSurface>` + 本仓库组件 | `src/scenarios/a2ui-chat/ChatView.vue` |
| 界面动作回传 | `createA2ui({ onAction })` → `POST /api/action` | `chat.ts` |
| agent 函数往返（双向 RPC） | `createA2ui({ onOutbound })` → `toWireMessage()` → `POST /api/agent-function` | `chat.ts` / `server/functions.mjs` |

一处关键设计：**会话持有一份 `RendererState` 活整场**（`server/conversation.mjs`）。
模型第二轮回 `updateDataModel` 时，解析器要能查到上一轮那张 surface，否则按协议就该拒。
这就是"界面能原地更新"的技术前提，也是 chat 型 agent（每轮新 state）和 canvas 型 agent 的分界。

### 流式的"看得见"与"看不见"

文字是真流式的：模型每吐一段，这里就多一条 `text` part，界面逐字追加（`server/pipeline.test.ts`
里有一条测试专门钉住"同一段散文被拆成多个 part"）。

但**第一次建界面那一段是静默的**，这不是 bug：`createSurface` 在协议里是原子的
（同一 surfaceId 重复创建即报错），所以解析器要等整条消息闭合、整树校验通过才下发。
一张 4 KB 的界面就是十几秒没有一个 part —— 观感上像卡死。

为此服务端在块内每 250 ms 发一条 `progress`（`{ kind: "building", bytes }`，不在正文里），
前端据此把三个点换成"模型正在写界面 · 已收到 4.1 KB"；首字没来之前则显示一个走动的秒数，
因为 catalog prompt 有 40 多 KB，首字常要 5–12 秒。

`updateComponents` 不受这个限制——它是"会增长"的消息，边写边发，所以**改已有界面本来就是
流式的**，只有第一次建界面会静默。`updateDataModel` 同样是"会增长"的，但服务端只把**块闭合前
的最后一份**发给渲染器（`server/turn.mjs` 的 `pendingData`）：数据是"填值"，晚几百毫秒没有
观感损失，而中间那几帧会让表单先被清空再逐键长回来。

但"会增长"也意味着中间帧必然不完整：先生成的 `root` 会引用还没生成的子组件，改结构时也会
把旧组件留在原处（协议没有任何消息能删除单个组件）。渲染器默认逐帧按整树严格校验，这种帧
会被整帧丢弃 —— 表现是"表单一直不更新，直到最后一条一起出现"，控制台还会刷一串
`INTEGRITY_ERROR`（`Dangling reference` / `Orphaned component` / `is not reachable from root`，
每条重复两遍是因为组级通道和 surface 通道都订阅了）。

现在渲染器按官方 `@a2ui/agent` 的 `RendererState` 那样分两步：`a2ui.ts` 打开 `deferTopology`
（投递阶段放宽引用、根和可达性，未知组件仍然拒绝），`chat.ts` 在 `done` 时调
`store.checkTopology(surfaces)` 按整树严格复检。所以中间帧立刻生效、界面边写边长，
真正的悬空引用和"新增了却接不上的组件"仍然会在收尾时报出来。

顺带一个反例值得记住：截图里 DevTools 的 EventStream 面板能看到时间列——6 条文字在 237ms 内
一起到达，接着静默 9.5 秒（在写界面块），然后表单和余下 7 条文字在 260ms 内一起到达。
**上游按批发**，收到就整段贴上去，看起来就是"一次性输出"。所以前端加了一层打字机
（`src/app/typewriter.ts`）：只把"正在生成那一轮的最后一段"摊成逐字显示（约 40 字/秒，
积压超过 60 字提速追赶），已完成的轮次和界面之前的文字一律整段。

这条链路还钉住了两个容易踩的 Vue 反应性坑，测试里都有对应用例：
`turns.push(rawTurn)` 之后继续改 `rawTurn` 不会触发更新（`computed` 会一直拿旧值），
所以 assistant 轮必须先 `reactive()` 再推入；打字机也不能按"记得的 key"判断是否截断，
否则第一帧就会把整段露出来。

还有一个协议层面的陷阱值得记住：`updateDataModel` 在流式下会**先来一帧只有 `surfaceId` 的**
（`value` 在协议里是必填，所以那一帧其实不合法，是解析器"边写边发"的中间态）。渲染器若照
"无 `path` = 整份数据模型"套上去，会把根设成 `undefined` —— 表单被清空、所有 `@path` 绑定
都取不到值、`@checks` 里的 `required` / `regex` 收到 `value: undefined` 后报
`EXPRESSION_ERROR`。`@ui-sdk-a2ui/core` 现在会直接丢掉这种帧（`withoutIncompleteDataModel`），
后面完整的那一帧照常生效。

另外模型很容易把列表追加写成 `path: "/items/-"`（那是 JSON Patch 的语法）。A2UI 的路径是
RFC 6901 指针，`-` 会被渲染器以 `non-numeric segment` 拒掉 —— 正确写法是整份写回
`path: "/items"` + 完整数组，这条规则已经写进系统提示。

## 动作要带上数据模型

`/api/action` 除了 `action` 还会带 `dataModel`。`createSurface.sendDataModel` 为真时，渲染器
本来就得把数据模型随动作交回去 —— 协议里的形状是 `rendererDataModel` 的 `{ version, surfaces }`；
官方 `@a2ui/agent` 0.4.0 还不消费那条消息，所以这里先把它作为请求体的一等字段，服务端再把它
讲给模型听（`server/turn.mjs` 的 `actionToUserMessage`）。

不带这一步的后果很具体：用户删第 0 行，动作里只有 `index=0`，模型写回整份 `/items` 时凭上下文
重编一个数组，用户已经填好的第 2 行就被空值覆盖了。

## 端点

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/api/health` | 模型与 catalog 概况；`scripts/dev.mjs` 靠它判断后端就绪 |
| POST | `/api/chat` | SSE：一句话 → 文本 part + A2UI part（块内另有 `progress` 心跳） |
| POST | `/api/action` | SSE：界面动作 → 模型回写 |
| POST | `/api/agent-function` | JSON：协议原文的 `callAgentFunction` 信封（`callFunction["@call"]`）→ `{ value }` / `{ error }`；前端把它包成 `agentFunctionResponse` 结掉挂起的调用 |

每轮都重新协商 catalog：宿主可能中途 `addCatalog()`，而 catalog 集合一变，会话里的 surface 就得重建。

## 两套 catalog，和一份必须共享的声明

- **主 catalog**：官方 basic（18 组件 / 14 函数）派生，多一个只在 agent 侧实现的 `queryBudget`。
- **自建 catalog** `https://ui-sdk.example/catalogs/chat.json`：`StatGrid` / `OptionChips` 两个宿主组件，
  文档由渲染器通过 `inlineCatalogs` 送过去（basic 那份 40KB 不重发，agent 自带）。

`shared/chat-catalog.mjs`（组件 schema）和 `shared/agent-functions.mjs`（agent 函数声明）是两边的**同一份**来源。
后者容易被忽略：派生 catalog 沿用 basic 的 id，agent 侧激活的是它自己那份，少一个声明，
模型输出里绑了这个函数的整块就会被 `Unrecognized function` 拒掉——本地能复现（差旅报销场景）。

## 为什么不用 AI SDK / 不引 Express

- 这一层要交给 `@a2ui/agent` 的是**模型原始文本**。中间任何"message part"抽象都会改变段边界，
  而流式解析器的行为正是要验的东西——夹具不能把被测对象盖住。手写 ~40 行 fetch + SSE 足够，
  将来产品化要迁移的话，迁移点被 `server/model.mjs` 挡住。
- 4 条路由没有中间件需求，而 SSE 恰恰是框架最容易"帮你缓冲"的地方。原生 `http` + `X-Accel-Buffering: no` 最省心。

## 界面上能验什么

- 三句建议：「帮我做个差旅报销单」「我要请假三天」「看看本周经营数据」。
- 填表 → 提交 → 状态行由模型 `updateDataModel` 原地改（turn 尾部会写"更新数据 N 处"，同一字段的渐进增长只算一处）。
- 「查部门预算」按钮走 `callAgentFunction` → `/api/agent-function` → `agentFunctionResponse`，值回到界面。
- 右侧检查器：「导出能力声明」看字节数与被跳过的内联份数；Trace 面板看每一轮/每次动作/每次函数调用的原始 payload。
- 切模型对照：同一个提示词，不同模型对"要不要出界面、出几张"的判断差别很大。

## 自测覆盖了什么

- `server/pipeline.test.ts`（node 环境）：catalog 协商、提示词生成、脚本模型输出被解析成 A2UI 消息、
  动作轮只发 `updateDataModel`、多 catalog 并存、surfaceId 唯一、坏块不炸整轮（`afterRejectedBlock: "continue"` 产 `ErrorPart`）。
- `src/scenarios/a2ui-chat/chat.test.ts`（jsdom）：假传输 + **真渲染器 + 真 Vue 挂载**，
  验"文本块 + surface 锚点"的顺序、组件真的渲染到 DOM、渐进更新只计一处、错误块只提示不清界面。
- `src/app/shell.test.ts`（jsdom）：外壳控件必须是 ui-sdk 部件（`data-slot="button|textarea|select-trigger"`），
  输入区仍是「发送」、空草稿禁用 —— 这条守的是「driver 能不能操作试验台自己」。

## 已知边界

- 会话在进程内存里（TTL 30 分钟），重启后端即丢；跨进程部署要换存储。
- `store.getRendererCapabilities({ includeInlineCatalogs: true })` 会把 basic 的 40KB 也内联进来，
  前端在 `rendererCapabilities()` 里自己剥掉。这属于包侧该修的点，已记入 beta.4 候选。
