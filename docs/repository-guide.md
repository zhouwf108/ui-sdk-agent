# 仓库指引：ui-sdk-agent

> 面向接手者的团队知识条目。核对时间 2026-12-14，核对方式：通读源码 + 实际执行 `install / build / typecheck / test`。
> 与本文冲突时以 `AGENTS.md` 和包内 `README.md` / `docs/*.md` 为准；文档漂移见第 6 节。

---

## 1. 项目用途与整体定位

一句话：**给 `@ui-sdk/core` 的页面 agent 补一层「可被信任地驱动」的运行时，并给 agent 一套描述界面的渲染器。**

两个方向，两个 npm scope，互不依赖：

| 方向 | scope | 解决什么 |
| --- | --- | --- |
| **agent 怎么操作页面** | `@ui-sdk-agent/*` | 策略与确认、任务作用域、等待、视觉反馈、WebMCP / WebSocket 桥 / MCP 三条入口 |
| **agent 怎么描述页面** | `@ui-sdk-a2ui/*` | 把 A2UI 1.0 的声明式 JSON 渲染成 ui-sdk 部件，渲染结果同样能被 agent 看到和操作 |

上游 `@ui-sdk/core` 负责「页面上有什么、怎么改」（`snapshot` / `query` / `act`、变更流、`data-agent-confirm` 等 DOM 安全属性）；
本仓库不实现模型、不做 agent 框架、不渲染业务组件、**也不提供生产级服务端**——桥与 MCP 的监听、鉴权、进程生命周期归调用方。

核心设计立场（决定了几乎所有实现细节）：

- **人在环**：带 `data-agent-confirm` 的步骤必须真人点「允许」；没有确认宿主就直接 `needs-person` 失败，不空等。
- **一个策略点**：所有入口（控制台、调试面板、WebMCP、WS 桥、MCP）共用同一个 driver 实例，不存在「换入口绕过确认」。
- **人看得见**：每一步执行前先高亮目标组件，整屏有呼吸轮廓和角标，等人确认时转琥珀色。
- **可组合**：页面侧入口只依赖 `@ui-sdk/core` 与 DOM，不依赖 Vue / React；框架只在宿主适配。

仓库还有一个隐含定位：**参考集成**。`apps/web` 是「应用该怎么接」的范本，`scripts/` 是「宿主服务该怎么写」的范本，两者都不属于要发布的包。

---

## 2. 技术栈

| 类别 | 选型 | 备注 |
| --- | --- | --- |
| 运行时 | Node **>= 20**（实测 22.23）、pnpm **10.28.2** | `packageManager` 字段锁定，根 `package.json` 无 `engines` |
| 包管理 | pnpm workspace（`apps/*` + `packages/*`） | 不做依赖提升，读库文档要去各包自己的 `node_modules` |
| 构建 | Vite 8、rolldown、esbuild 0.28 | driver 的 MCP 入口单独用 esbuild 打成 Node ESM |
| 前端 | Vue 3.5（`<script setup lang="ts">`）、vue-router 5、React 19（a2ui-react + demo） | |
| 类型 | TypeScript ~6.0、vue-tsc 3.3 | 各包 `tsconfig.json` + 构建用 `tsconfig.build.json` |
| 样式 | Tailwind CSS v4（`@tailwindcss/vite`）+ `@ui-sdk/core/web.css` 默认皮肤 | 皮肤在 `components` 层，Tailwind utilities 可覆盖 |
| UI | `@ui-sdk/vue` / `@ui-sdk/core` **0.1.0-beta.24（精确版本）**、`@ui-sdk/react` 同版本 | headless 组件 + 默认皮肤 |
| 表格 / 表单 | `@tanstack/vue-table` **v9.3**、`@tanstack/vue-form` **v1.33** | v9 是重写版，特性与行模型都要显式登记 |
| 测试 | Vitest 5 + jsdom + Testing Library | web 的 `testTimeout` 放宽到 20s（等 ui-sdk 过渡帧） |
| 协议 | MCP（stdio + Streamable HTTP）、自有 WS 线协议 | `ws` 只被 `scripts/` 使用 |
| A2UI | `@a2ui/web_core` ^0.17 | 只被 `a2ui-core` 依赖 |

版本策略：仓库内互相依赖一律 `workspace:*`；对上游 `@ui-sdk/*` 用**精确版本**，`pnpm check:deps` 会校验 4 个应用/适配器引用的是同一版，否则页面会装进两份 primitives 和两份 CSS。

---

## 3. 目录结构与关键模块

```
apps/
  web/                 示例应用（用户 / 角色管理 + 组件预览），agent 集成的参考实现
  a2ui-vue-demo/       A2UI Vue 渲染器 playground，消费构建产物
  a2ui-react-demo/     同上，React 版；验证同一份 JSON 在另一框架下的渲染
packages/
  agent-driver/        @ui-sdk-agent/driver  驱动层 + 桥客户端 + MCP 协议层 + 视觉层
  a2ui-core/           @ui-sdk-a2ui/core     A2UI 1.0 协议层（框架无关）
  a2ui-vue/            @ui-sdk-a2ui/vue      A2UI JSON → @ui-sdk/vue 部件
  a2ui-react/          @ui-sdk-a2ui/react    A2UI JSON → @ui-sdk/react 部件
scripts/               本机服务示例：桥 + 可选 HTTP MCP + stdio MCP + 发布门禁，不属于任何包
docs/                  跨包说明、路线图、发布流程（本次新增本文件）
snapshots/             README 里两段 MCP 演示的 webp 素材
.agents/ .claude/      随仓库分发的 ui-sdk skill（skills-lock.json 记录来源与 hash）
AGENTS.md              面向 coding agent 的仓库约定，**比 README 新**
```

### 3.1 `packages/agent-driver`（项目核心）

框架无关，`main` / `types` 指向 **TS 源码**（由宿主 bundler 编译），只有 `./mcp` 指向预构建 `dist/node/mcp.mjs`。

| 模块 | 职责 |
| --- | --- |
| `driver.ts` | `createDriver` / `buildDriver`：把 core 的 agent 包成 `policy → presence → confirm → allow` 的流水线，管 run / task / state |
| `human.ts` | `createHumanScope()`：计数式「这段调用是人自己发的」，面板命令免确认 |
| `confirm.ts` | `createConfirmBroker()`：单飞、可中止、卸载收尾、**默认不就绪**；UI 归宿主 |
| `wait.ts` | `driver.wait({ kind })`：`appear` / `disappear` / `value` / `text` / `action` / `change` / `quiet`，超时抛错误而不是返回 `false` |
| `highlight.ts` | 逐组件描边 + `popover` 角标；`follow()` 在 agent 变更落地后淡出 |
| `affordances.ts` | 整屏呼吸轮廓 + 角标，`pointer-events: none`；盯 `toggle` / `dialog[open]` 自动回到 top layer |
| `bridge.ts` | 浏览器侧 WS 客户端 `attachBridge` |
| `remote.ts` | 把桥的 HTTP 面包成同一个 `PageGateway` |
| `gateway.ts` | `localGateway`：页面内 driver → `PageGateway`，含 200 条变更环形日志 |
| `mcp.ts` | `createMcpServer().handle()`，6 个工具 + `instructions`，不含传输 |
| `webmcp.ts` | 浏览器内置 agent 的工具注册（宿主有 `document.modelContext` 才生效） |
| `types.ts` | 纯类型入口，`./contract` 单独导出 |
| `errors.ts` | `DriverError`，7 个错误码 |

子入口：`.`, `./contract`, `./affordances`, `./highlight`, `./confirm`, `./webmcp`, `./bridge`, `./gateway`, `./remote`, `./mcp`。
`docs/llms.txt`、`docs/agents.md`、`docs/protocol.md` 是**对外契约**，由 `src/docs.test.ts` 守着（入口名、错误码、工具名必须与代码一致）。

### 3.2 `apps/web`（参考集成）

```
src/
  main.ts           挂载、DEV 暴露 window.agent / window.agentTask、接 WebMCP 与桥、路由后清高亮
  router.ts         /users、/roles、/preview + 404 回到 /users，afterEach 写 document.title
  agent/            **全应用唯一 import 驱动包的地方**，index.ts 是唯一对外 barrel
    driver.ts       单例 + policy / presence / onStep / allow，创建 highlight 与 affordances 并 follow
    confirm.ts      createConfirmBroker + shallowRef 镜像（供 AgentConfirmHost 开合）
    webmcp.ts       只提供 onError
    bridge.ts       读 VITE_AGENT_BRIDGE_URL / TOKEN，重复调用先 dispose 旧客户端
  data/             内存数据层（users / roles refs + 写入即校验，抛中文错误）
  lib/              user-grid（可交互表格 primitive）、data-table（只读表格 primitive）、
                    agent-commands（面板命令解析）、theme（组件预览主题编辑）、*-parts
  components/       用户管理、角色/用户表单、删除确认、AgentPanel（DEV）、AgentConfirmHost（常驻）
  views/            RolesView、ComponentsView（7 个分区的组件预览）
```

三个要点：

- **agent 只能看见 ui-sdk 部件**。普通 `<a>` / `<table>` / `<div>` 不进 `snapshot`。所以导航用 `Button` + `router.push`，行级操作按钮带 `aria-label`（`编辑角色 管理员`）。
- **写入规则只有一套**：`store.ts` 的 `add*/update*/remove*` 校验并抛错，对话框、agent、面板走的都是它。
- **确认框是原生 `<dialog>` + `showModal()`**，不是 ui-sdk `Dialog`，并且整块 `data-agent-hidden`。

### 3.3 `packages/a2ui-*`（A2UI 渲染链）

- `a2ui-core`：`A2uiSurfaceStore`（surface / dataModel / 消息处理 / 双向 RPC）、`ComponentRegistry`、`Dynamic*` 绑定求值、`@checks`、catalog、`toWireMessage()`。**`src/**` 不允许出现 `import "vue"` 或 `.vue`**，由 `core.test.ts` 的源码扫描测试守着。
- `a2ui-vue` / `a2ui-react`：`createA2ui({ onAction, onError, onOutbound })` 返回 `{ store, registry, install, process, processAsync, mount }`；实现 basic catalog 的 **18 个组件**，未注册类型降级成 `unknown-type` 占位而不是整树失败。
- 关键收益与边界：交互控件（Button / TextField / CheckBox / ChoicePicker / Slider / DateTimeInput / Tabs / Modal）落在 ui-sdk 原语上，所以**进入 `snapshot()` 并能被 act**；`Text` / `Image` / `Icon` / `Video` / `AudioPlayer` / `Divider` 与布局容器不进（`a2ui-vue/src/agent.test.ts` 用 4 条用例锁住）。
- `a2ui-core` 的 catalog JSON 由 `scripts/build-catalog.mjs` 从 `@a2ui/web_core` 的 basic catalog 生成，产物 `src/catalog/ui-sdk.v1.json` 随包发布，给 agent 侧直接加载。

### 3.4 `scripts/`（参考宿主，不是包）

| 文件 | 作用 |
| --- | --- |
| `server.mjs` | WS 桥 `/__agent` + `GET /agent/status` + `POST /agent`；`--mcp` 时同端口再挂 `POST /mcp` |
| `mcp-stdio.mjs` | stdio MCP，一行一条 JSON-RPC，转发到桥的 HTTP 面 |
| `smoke-test.mjs` | 端到端冒烟（需 `pnpm dev` + `pnpm serve`） |
| `build-a2ui.mjs` | 顺序构建 core → vue → react（含 catalog 生成） |
| `check-deps.mjs` / `check-publish.mjs` / `check-consumer.mjs` | 发布门禁：依赖写法 / tarball 清单 / 仓库外消费者 SSR 验证 |
| `clean-dist.mjs` | 各包 `prebuild` 清理 |

安全默认值：非回环地址必须给 token（`AGENT_BRIDGE_TOKEN` / `UI_SDK_MCP_TOKEN`），否则拒绝启动；WS 握手与 HTTP 都校验 `Origin`。

---

## 4. 构建 / 测试 / 启动命令

```bash
pnpm install                 # 首次必须；pnpm 10.28.2，Node >= 20

pnpm dev                     # = apps/web 的 vite，默认 http://localhost:5173
pnpm build                   # vue-tsc -b && vite build（web）
pnpm preview                 # 预览 web 构建产物
pnpm test                    # 只跑 apps/web（41 个用例）
pnpm typecheck               # 先 build:a2ui，再递归跑所有包

pnpm build:driver            # 只构建 packages/agent-driver/dist/node/mcp.mjs（esbuild）
pnpm serve                   # 构建 driver 后起桥：127.0.0.1:5174（/agent + /__agent）
pnpm serve:mcp               # 同上，并同端口提供 /mcp
pnpm smoke                   # stdio MCP 端到端冒烟（需 dev + serve 同时在跑）

pnpm build:a2ui              # 顺序构建三个 a2ui 包
pnpm check                   # 发布门禁：check:deps → check:publish → check:consumer

pnpm dev:a2ui-demo           # A2UI Vue playground（predev 会自动 build:a2ui）
pnpm dev:a2ui-react-demo     # A2UI React playground
pnpm test:a2ui-demo / test:a2ui-react-demo

pnpm --filter <包名> test|typecheck|build    # 单包操作
```

**注意**：

- 脚本叫 `serve` 不叫 `server`——`pnpm server` 是 pnpm 内建的 store server，会静默吞掉同名 script（退出码 0、无输出、不监听端口）。
- `pnpm test` 的覆盖面只有 `apps/web`。全量要逐包跑（见 6.1 的已知失败）。
- 改过 `packages/agent-driver` 后必须 `pnpm build:driver`，否则 `scripts/*` 与 `./mcp` 用的还是旧产物。
- 本机桥默认 5174；`curl -s localhost:5174/agent/status` 可确认页面已连上。

### 环境变量

| 变量 | 侧 | 含义 |
| --- | --- | --- |
| `VITE_AGENT_BRIDGE_URL` | 页面 | 默认 `ws://127.0.0.1:5174/__agent`；设成 `off` 关闭桥 |
| `VITE_AGENT_BRIDGE_TOKEN` | 页面 | 以 `?token=` 附加 |
| `AGENT_BRIDGE_HOST` / `PORT` / `PATH` / `TOKEN` / `ORIGINS` / `TIMEOUT` | 桥服务 | 默认 `127.0.0.1` / `5174` / `/__agent` / 空 / 回环白名单 / 320s |
| `UI_SDK_MCP_PATH` / `UI_SDK_MCP_TOKEN` / `UI_SDK_MCP_ORIGINS` | 桥服务 | `--mcp` 时生效，token 与桥 token 相互独立 |
| `UI_SDK_BRIDGE_URL` / `TOKEN` / `TARGET` | MCP 适配器 | stdio / HTTP 客户端指向哪座桥、选哪个页面 |

---

## 5. 代码风格与协作约定

**代码风格**（没有 ESLint / Prettier / EditorConfig，靠约定与 review）：

- 2 空格缩进、**不加分号**、TS 里双引号；`.vue` 模板用 Tailwind 工具类。
- 注释写「为什么」不写「是什么」，多用 `/** */` 块；文件头常有一段定位说明。注释与提交信息都是中文。
- 导出按职责拆文件，barrel（`src/agent/index.ts`、各包 `src/index.ts`）负责收敛；不写「兼容层」「旧名字再导出」。
- 测试与被测文件同目录、同前缀（`driver.ts` ↔ `driver.test.ts`），断言偏向锁行为边界（top layer、单角标、错误码）。

**架构约定**（这几条最容易在 review 里被打回）：

1. `apps/web` 里只有 `src/agent/` 可以 `import "@ui-sdk-agent/driver"`；页面组件与路由只从 `@/agent` 拿。
2. 不要新增第二个 `policy`。任何新入口只要调 `driver.agent.act`，就自动继承确认门。
3. WebMCP 不要用 core 的 `registerTools(agent, { allow })`：它用 WeakMap 按 agent 对象查 `allow`，而 driver 的 agent 是包装对象，结果会是「信息量为零的报错」。
4. 新增可交互 UI 必须是 ui-sdk 部件，否则 agent 看不见；静态表格用 `data-table` primitive，可交互行用 `user-grid`；自定义 primitive 要在 `definePrimitive` 里声明 `agent: { actions: [...] }` 才暴露动作。
5. 视觉层留在 top layer：ui-sdk 的弹层是 `popover="manual"`，`z-index` 追不上；改动时保住 `toggle` / `beforetoggle` 捕获监听与微任务重抬。
6. 需要能被 agent 操作的对话框必须带 `modal="trap-focus"` **且** `:close-on-outside-press="false"`，否则「点允许」会被当成外部点击，弹窗先关、按钮消失、步骤超时。

**依赖与发布**：

- 新增包内互相依赖一律 `workspace:*`；发布只能用 `pnpm publish`（`npm publish` 不替换 `workspace:*`），且必须在包目录内执行（`pnpm -C ... publish` 在 10.28.2 上会 `EUSAGE`）。
- `@ui-sdk-a2ui/*` 三个包**同号 lockstep**，顺序 core → vue / react；版本只在发布提交里 bump；tag 命名 `<包名>@<版本>`，只给本轮真正发布的包打 tag。
- `develop` 开发、`main` 发布态（详细步骤 `docs/release.md`）；`master` 是改造前的单包结构，只作历史参考。
- 文档即契约：新增导出入口 / 错误码 / MCP 工具必须同步 `docs/llms.txt` 与 `docs/protocol.md`，否则 `docs.test.ts` 红。
- 用 ui-sdk 之前先读 `apps/web/node_modules/@ui-sdk/vue/docs/llms.txt`，并按需查 `core.md` / `rendering.md`；仓库自带 `ui-sdk` skill（`skills-lock.json` 锁来源）。

---

## 6. 接手时值得注意的问题

### 6.1 已实测：全量测试在当前 Linux 环境下不绿

- `packages/agent-driver/src/docs.test.ts` 起不来：
  `Error: ENOENT ... open 'workspace/ui-sdk-agent-v9x2zzmx/packages/agent-driver/package.json'`。
  原因在第 10 行 `import.meta.url.replace(/^file:\/\/\//, "")`：把 `file:///workspace/...` 变成了无前导斜杠的相对路径，只有 Windows（`file:///D:/...`）才碰巧正确。
  正确写法是 `dirname(dirname(fileURLToPath(import.meta.url)))`。
- 影响被放大：`pnpm -r test` 是 **fail-fast**，这一条失败会让后面的 `apps/web` 根本不执行。
- 绕过办法：逐包跑 `pnpm test`（web）、`pnpm --filter @ui-sdk-agent/driver test` 等。除该文件外实测全绿：
  web 41、driver 97、a2ui-core 17、a2ui-vue 31、a2ui-react 20、两个 demo 各 7（合计 220）。

### 6.2 构建顺序是有前提的

- `a2ui-core` / `a2ui-vue` / `a2ui-react` 的 `main` / `types` 指向 `dist`。**先 `pnpm build:a2ui` 再 typecheck**，否则 react/vue 包会报一堆 `Cannot find module '@ui-sdk-a2ui/core'`。根脚本 `pnpm typecheck` 已经内置这一步，单独跑 `pnpm -r typecheck` 才会踩。
- `packages/agent-driver` 的页面入口发的是 TS 源码，`./mcp` 发的是 `dist/node/mcp.mjs`；只改源码不 build，Node 侧仍是旧逻辑。
- demo 的 `predev` / `prebuild` / `pretest` 会各自触发 `build:a2ui`；并行跑递归任务时它们会同时 clean/build 同一份 `dist`，出现过 `Failed to resolve import "@ui-sdk-a2ui/react"` 的假失败。按顺序单独跑即可复现绿灯。

### 6.3 文档漂移

- 根 `README.md` 落后于代码：仍在描述 `src/agent.ts`、`src/lib/高亮`、`frames` 这类旧布局；实际是 `src/agent/{driver,confirm,webmcp,bridge}.ts`，视觉层分别叫 `highlight` 与 `frames`（`createAffordances()` 实例）。
- `docs/agent-roadmap.md` 记于 2026-12-04，其中 B1 / C3 / D2 / E2 / E3 等已落地，条目里的行号也漂了；读它时只看「还没做」的部分。
- `AGENTS.md` 是当前最准确的约定文件，但它是给 agent 读的长文，人接手建议先看本文件再回查它。
- `docs/release.md` 的例子是 PowerShell，且假设存在 `main` 分支。

### 6.4 环境 / 仓库状态

- 当前 checkout 的历史被压成 **1 个提交**（`252d261`），`git log` / `blame` 无法用来追溯演变；本地只有 `develop` 与任务分支 `trae/...`，**没有 `main`、没有 `master`**。发布流程里引用的分支在本环境不存在。
- 仓库**没有 CI 配置**（无 `.github/`），也没有 lint / format 脚本；质量门就是 `pnpm test` + `pnpm typecheck` + `pnpm check`。
- `pnpm check` 里 `check:publish` / `check:consumer` 只覆盖三个 a2ui 包；`check:deps` 扫全仓库依赖写法，但**不验证 `apps/web` 与 `agent-driver` 是否能发布 / 构建**。
- `node_modules` 未入库，首次 `pnpm install` 需要网络；安装时会提示 `Ignored build scripts: esbuild`，不影响现有脚本（需要时 `pnpm approve-builds`）。
- `pnpm build` 产物单 chunk **1.35 MB / gzip 449 kB**，Vite 会警告超过 500 kB（主要是 ui-sdk 全量 + 预览页）；如果接手后要做性能优化，这是第一个切口。

### 6.5 设计上的坑（改动前必读）

- **确认框必须是原生 `<dialog>`**：ui-sdk 的 overlay 栈会把第二个弹窗排队，导致「请求挂起、框不出现」。改成 ui-sdk `Dialog` 会让 agent 的 `press` 卡到超时。
- **有人值守假设**：`presence()` 要求 `confirm.ready && document.visibilityState !== "hidden"`。后台标签页、无头环境直接 `needs-person`；这是刻意设计，不要为了「跑通脚本」把它改成恒真。
- **视觉层在 top layer**：角标用 `popover="manual"`，`affordances` 监听 `toggle` / `beforetoggle`（事件不冒泡，必须捕获阶段）并在微任务里重抬。挪回 `z-index` 会被弹窗遮罩压暗。
- **高亮的时序**：`highlight.mark()` 会等一帧 + 180ms dwell，所以是「先亮后变」；`follow(driver.agent)` 只在 `source === "agent"` 的变更上收尾，另有 3s watchdog 兜住无变更步骤。去掉 dwell 会让人看不清改的是哪。
- **task 不是规划器**：`driver.task.begin/end` 只标记「同一件事还在进行」，120s 无活动自动关闭；规划交给宿主。
- **A2UI 不是所有东西都能被操作**：纯展示组件与布局容器不进 `snapshot`，需要「agent 可读可点」就选交互控件。
- **TanStack Table v9**：特性与行模型都要登记（`createFilteredRowModel()` / `createSortedRowModel()`），否则 state 变了行不变；单元格 id 用位置而非 `cell.id`；排序/筛选后要 `ensureActive()` 兜住越界 `active`，否则网格丢掉唯一 tab stop。
- **表单校验**：`form.handleSubmit()` 在 `canSubmit === false` 时不再跑校验，错误文案会停在旧值，所以每个字段都配 `onChange` 校验。
- **ui-sdk 组件的一些根节点忽略 `class`**（Combobox / Autocomplete / DatePicker / Calendar / FileInput / ColorPicker / TokenInput / TriggerMenu），需要固定宽度时外面套 `div`。

### 6.6 仍待办（来自 `docs/agent-roadmap.md` + `AGENTS.md`）

- `act` 端到端超时（组件返回未决 Promise 时，调用方会一直挂着，整屏呼吸灯也不灭）。
- `observe` 游标：`localGateway` 是 200 条环形日志，只支持整段读 + `clear`，增量读取会丢。
- MCP 侧 `page_targets` 选页：会话中无法切换标签页（只有启动期 `UI_SDK_BRIDGE_TARGET`）。
- 确认疲劳：跨页流程会连问 2–3 次等价确认，尚无「本任务内不再问同类」。
- 兜底策略表（读/写/删）、`page_audit` 只读审计、WebMCP 补 `page_task`。

---

## 7. 速查

**驱动错误码**：`timeout` / `needs-person` / `refused` / `denied` / `no-page` / `invalid` / `disposed`（过桥序列化成 `{ code, message }`，过 MCP 进 `isError` 文本）。

**MCP 六个工具**：`page_snapshot`、`page_query`、`page_act`、`page_observe`、`page_task`、`page_wait`。
`initialize` 返回的 `instructions` 第一条就是「什么时候先 `page_task`」——模型唯一会完整读的一段话，改工具面时别动它。

**WebMCP**：注册 core 的 3 个工具（`snapshot` / `query` / `act`），执行仍走 driver；浏览器不支持 `document.modelContext` 时是空操作。

**页面侧三个 DOM 开关**：`data-agent-confirm="…"`（必须人按）、`data-agent-hidden`（agent 不可见）、`data-agent-secret`（值显示 `[redacted]`）。

**驱动状态**：`{ phase: idle | busy | waiting | disposed, task, depth, run, waiting, revision }`，`driver.subscribe()` 推变化。

**端口**：web 5173、桥 5174、MCP HTTP `http://127.0.0.1:5174/mcp`。
