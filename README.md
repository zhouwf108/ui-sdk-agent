# ui-sdk 前端工程

Vite + Vue 3 + TypeScript + Tailwind CSS + [UI SDK](https://ui-sdk.dev) 的起始项目，现在是一个 pnpm workspace：

```
apps/web                示例应用（用户 / 角色管理 + 组件预览）
apps/a2ui-vue-demo      A2UI 渲染器 demo（消费包的公开入口，可当 playground）
apps/a2ui-react-demo    同上，React 版；验证同一份 JSON 在另一个框架下的渲染
apps/a2ui-svelte-demo   同上，Svelte 5 版
apps/a2ui-solid-demo    同上，Solid 2 版
apps/a2ui-angular-demo  同上，Angular 22 版
apps/a2ui-web-demo      同上，Web Components 版（无框架运行时，纯 TS + 自定义元素）
packages/agent-driver   @ui-sdk-agent/driver：driver 层 + 桥客户端 + MCP 协议层 + 视觉层
packages/a2ui-core      @ui-sdk-a2ui/core：A2UI 1.0 协议层（框架无关）
packages/a2ui-vue       @ui-sdk-a2ui/vue：把 A2UI JSON 渲染成 @ui-sdk/vue 部件
packages/a2ui-react     @ui-sdk-a2ui/react：把 A2UI JSON 渲染成 @ui-sdk/react 部件
packages/a2ui-svelte    @ui-sdk-a2ui/svelte：同上，Svelte 5（转发 .svelte，宿主插件编译）
packages/a2ui-solid     @ui-sdk-a2ui/solid：同上，Solid 2
packages/a2ui-angular   @ui-sdk-a2ui/angular：同上，Angular 22（AOT 预编译）
packages/a2ui-web       @ui-sdk-a2ui/web：同上，Web Components（DOM + <ui-*> 自定义元素，无框架运行时）
scripts/                本机服务示例（桥 + 可选 HTTP MCP、stdio MCP），不属于包
```

两个 scope 分工：`@ui-sdk-agent/*` 是 **agent 怎么操作页面**（driver / MCP / confirm），
`@ui-sdk-a2ui/*` 是 **agent 怎么描述页面**（A2UI 协议层与各框架渲染器）。

## 技术栈

| 依赖 | 用途 |
| --- | --- |
| [Vite](https://vite.dev) | 开发与构建 |
| [Vue 3](https://vuejs.org) | 视图框架（`<script setup lang="ts">`） |
| [Tailwind CSS v4](https://tailwindcss.com) | 工具类样式，通过 `@tailwindcss/vite` 插件接入 |
| `@ui-sdk/vue` | headless 组件，按入口导入，如 `@ui-sdk/vue/button` |
| `@ui-sdk/core` | 组件行为层（peer 依赖），并提供默认皮肤 `web.css` |
| [`@tanstack/vue-table`](https://tanstack.com/table) | 表格数据模型（v9）：排序、按列筛选、行模型 |
| [`@tanstack/vue-form`](https://tanstack.com/form) | 新增用户表单的值与校验 |

## 命令

```bash
pnpm install     # 安装全部 workspace 依赖
pnpm dev         # 本地开发（= pnpm -C apps/web dev）
pnpm build       # 类型检查 + 生产构建
pnpm test        # primitive 与页面测试
pnpm typecheck   # 递归跑各包的类型检查
pnpm preview     # 预览构建产物
pnpm serve       # 构建驱动包并起本机服务：/agent + /__agent，127.0.0.1:5174
pnpm serve:mcp   # 同上，并在同一端口提供 /mcp
pnpm build:driver # 只构建 packages/agent-driver/dist/node（桥与 MCP 用）
pnpm check       # 发布门禁：依赖写法 + tarball 清单 + 仓库外消费者验证
```

发版步骤：`@ui-sdk-a2ui` 七包见 [docs/release.md](docs/release.md)，`@ui-sdk-agent/driver` 单包见
[docs/release-driver.md](docs/release-driver.md)。

脚本叫 `serve` 而不是 `server`：pnpm 自带了 `pnpm server`（管理 store server），
会把同名 script 遮掉——`pnpm server` 退出码为 0、没有任何输出，也不监听端口。

## 目录

```
apps/web/
  index.html
  vite.config.ts       # Vue、Tailwind 插件与 @ 别名
  vitest.config.ts
  tsconfig*.json
  public/
  src/
    App.vue            # 渲染用户管理页面
    main.ts            # 挂载应用，DEV 下暴露 window.agent / window.agentTask，接桥与 WebMCP
    agent.ts           # createDriver：策略、确认、在场、任务；affordances 视觉层
    style.css          # Tailwind 入口 + UI SDK 默认皮肤 + 主题覆盖
    components/        # 用户管理、角色管理、确认框、组件预览
    data/              # 用户与角色示例数据
    lib/               # 表格 primitive、高亮、命令解析、WebMCP 注册
packages/agent-driver/
  src/                 # createDriver / wait / affordances / bridge / mcp / remote
  README.md            # 包的定位、API 与安全模型
docs/                  # 跨包的说明与路线图
```

## 表格与表单的分工

- **`@tanstack/vue-table` v9**：只做数据模型 —— 列定义、排序状态、列筛选状态、`getRowModel()`。
- **`@ui-sdk/core` 的 `createGridFocus`**：只做交互 —— 一个 tab stop、方向键 / Home / End / PageUp，见 `apps/web/src/lib/user-grid.ts`。
- **`@tanstack/vue-form`**：字段值与校验；**ui-sdk `Field` / `FieldError`** 负责把错误接到 `aria-invalid`、`aria-describedby`。
- **Tailwind**：视觉。

几个 v9 特有的坑，改代码前先看：

1. 特性和**行模型**都要登记，只登记特性时 state 变了行不变：

   ```ts
   const features = tableFeatures({
     columnFilteringFeature,
     rowSortingFeature,
     filteredRowModel: createFilteredRowModel(),
     sortedRowModel: createSortedRowModel(),
     filterFns: { equals: filterFn_equals },
     sortFns: { text: sortFn_text },
   })
   ```

2. 单元格 `id` 用**位置**（`user-grid-${row}-${col}`），不要用 `cell.id`：后者随排序变化，网格会丢掉活动单元格。
3. 排序 / 筛选会改变行数，越界的 `active` 会让网格失去 tab stop；`user-grid.ts` 里用 `inRange` 兜底并 `ensureActive()` 收回第一格。
4. `form.handleSubmit()` 在 `canSubmit` 为 false 时不会再跑校验，错误文案会停在旧值 —— 所以每个字段都配了 `onChange` 校验。

## AI agent 桥

页面侧的执行面来自 `packages/agent-driver`（`@ui-sdk-agent/driver`）：

- `apps/web/src/agent/` 是应用里唯一 import 驱动包的地方，按职责拆开：`driver.ts`（`createDriver()` 包住 core 的 `createAgent`：`policy` 决定放行 / 确认 / 拒绝，`presence` 判断有没有人能回答，`confirm` 接到 `AgentConfirmHost`，`allow` 负责在改动前高亮；同时创建 `humanScope`、高亮实例 `highlight` 与整屏轮廓 `frames`）、`confirm.ts`、`webmcp.ts`、`bridge.ts`，再由 `index.ts` 统一导出。
- `main.ts` 里 DEV 环境暴露 `window.agent` / `window.agentTask`，然后调 `registerWebMcpTools(agent)`（注册 `snapshot` / `query` / `act` 到浏览器 WebMCP）与 `connectPageBridge(driver)`（连本机桥）。

控制台示例：

```js
window.agent.snapshot()
await window.agent.act({ steps: [{ ref: "角色筛选", action: "setValue", args: ["编辑"] }] })
window.agentTask.begin("添加角色并绑定用户")   // 跨多次 act 的任务
```

页面侧可用的开关：`data-agent-confirm="..."`（必须人来按）、`data-agent-hidden`（对 agent 不可见）、`data-agent-secret`（值显示 `[redacted]`）。自定义 primitive 要在 `definePrimitive` 里加 `agent: { actions: [...] }` 才会暴露动作（见 `user-grid.ts` 的 `focusCell`）。

外部调用方走本机服务（`pnpm serve` / `pnpm serve:mcp`）：HTTP、stdio 与 `/mcp` 几条通道共用同一个 driver，不存在「换个入口就绕过确认」。服务实现与线协议见 [scripts/](scripts/) 与 [packages/agent-driver/docs/protocol.md](packages/agent-driver/docs/protocol.md)。


## 样式约定

`apps/web/src/style.css` 中按官方推荐顺序引入样式：

```css
@layer ui-sdk;
@import 'tailwindcss';
@import '@ui-sdk/core/web.css' layer(components);
```

`web.css` 提供默认外观，落在 `components` 层，因此 Tailwind 工具类（utilities 层）总能覆盖它。也可以删掉 `web.css` 这一行，完全用 Tailwind 自己写样式。

默认皮肤是直角风格（`--ui-radius: 0`），且颜色用 `light-dark()` 跟随系统主题。本项目页面只有浅色设计，因此在 layer 之外固定了浅色并覆盖圆角：

```css
:root {
  color-scheme: light;
  --ui-radius: 0.5rem;
}
```

写在 layer 之外才能盖过 `components` 层里的默认值；同理可以覆盖 `--ui-primary`、`--ui-border` 等变量。

## 使用组件

```ts
import { Button } from '@ui-sdk/vue/button'
import { Switch, SwitchThumb } from '@ui-sdk/vue/switch'
import { Toggle } from '@ui-sdk/vue/toggle'
```

多部件组件（如 Dialog）从同一入口导入各部分：

```ts
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@ui-sdk/vue/dialog'
```

组件通过 `data-*` 属性暴露状态，可直接配合 Tailwind 变体使用，例如 `data-pressed:bg-neutral-900`、`data-checked:`。文档：<https://ui-sdk.dev/docs/vue/installation>
