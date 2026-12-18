# @ui-sdk-a2ui/svelte

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

把 agent 生成的 **A2UI 1.0** 声明式 JSON 渲染成 [`@ui-sdk/svelte`](https://ui-sdk.dev) 的部件。
姊妹包：[`@ui-sdk-a2ui/react`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-react#readme)、
[`@ui-sdk-a2ui/vue`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-vue#readme)（同一个协议层）。

只做渲染：生成交给 `@a2ui/agent`，组件交给 `@ui-sdk/svelte`，传输交给宿主。

这样做的直接收益是：**可交互的控件都落在 ui-sdk 部件上，会出现在 `createAgent().snapshot()` 里，
agent 可以直接 `act` 它们**；同一个界面，既能被 agent 生成，也能被 agent 操作。

边界要说清楚：ui-sdk 的 agent bridge 是按**原语实例**注册的，不是扫描 DOM。
所以只有落在 ui-sdk 部件上的组件进快照：

| 进 `snapshot()` | 不进 `snapshot()` |
| --- | --- |
| `Button`（`button`）、`TextField`（`input` / `textarea` / `number-input` / `password-input`）、`CheckBox`、`ChoicePicker`、`Slider`、`DateTimeInput`、`Tabs`、打开的 `Modal`（`dialog`） | `Text` `Image` `Icon` `Video` `AudioPlayer` `Divider`，以及 `Row` `Column` `List` `Card` 这些布局容器 |

纯展示组件没有可操作的动作，缺的只是"agent 只读快照时读不到这段文字"；
浏览器无障碍树里它们照样在，而且嵌在部件里的文字会作为 `label` / `text` 出现
（按钮里的 `Text` 就是按钮名，弹窗里的 `Text` 就是 dialog 的 `text`）。

## 安装

```bash
pnpm add @ui-sdk-a2ui/svelte @ui-sdk/svelte @ui-sdk/core svelte
```

`@ui-sdk/svelte` / `@ui-sdk/core` / `svelte` 是 peer 依赖，需要宿主自己装（Svelte ≥ 5.33）。

给 LLM / agent 的紧凑集成指南（API 表、RPC 规则、边界）是随包发布的
[`docs/llms.txt`](./docs/llms.txt)。

## 用法

```svelte
<script lang="ts">
  import { A2uiProvider, A2uiSurface, createA2ui, toWireMessage } from "@ui-sdk-a2ui/svelte"

  // createA2ui 不碰 DOM：可以在模块顶层（甚至服务端模块里）创建。
  const a2ui = createA2ui({
    // 用户点了带 action 的控件，或本地函数把动作派发回 agent
    onAction: (action) => sendToAgent(action),
    onError: (issue) => console.warn(issue.code, issue.message),
    // 渲染器要发给 agent 的协议消息（action / callAgentFunction / rendererFunctionResponse / error）
    onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
  })

  // 传输层拿到什么就投什么：一条、一批、SSE 分行解析后的对象都行
  socket.onmessage = (event) => a2ui.process(JSON.parse(event.data))
</script>

<A2uiProvider store={a2ui.store} registry={a2ui.registry}>
  <A2uiSurface surfaceId="main" />
</A2uiProvider>
```

Svelte 没有 `app.use`：`<A2uiProvider>` 就是渲染器的注入点（内部是
`createContext()` + `setContext`），`A2uiSurface` 可以放到任意深度（路由、弹层、微前端子树都行）。
一个页面可以有多个 surface；`deleteSurface` 之后 DOM 与内部状态一起清空。

surface 还没拿到根节点时可以给一段占位内容：

```svelte
<A2uiSurface surfaceId="main">
  {#snippet placeholder()}
    <p>等待 agent 的 createSurface…</p>
  {/snippet}
</A2uiSurface>
```

不在 Svelte 组件树里时，`a2ui.mount("main", el)` 会用 `svelte.mount()` 挂一个独立 surface 并返回卸载函数
（浏览器环境；见下面的 SSR 说明）。

### SSR

上下文注入不依赖 DOM，首帧读写也是同步的，SvelteKit 里按下面的顺序接：

```ts
// +layout.server.ts —— 在服务端把 surface 投进同一个 store
import { a2ui } from "$lib/a2ui" // 模块顶层 createA2ui() 的那份
a2ui.process(messages)
```

```svelte
<!-- +layout.svelte -->
<A2uiProvider store={a2ui.store} registry={a2ui.registry}>
  {@render children?.()}
</A2uiProvider>
```

- `useA2uiNode` / `useSurfaceRoot` 的首帧值用 `$state` 惰性初始化**同步**读，
  所以 `svelte/server` 渲染出的 HTML 直接带内容，不会先出一层空壳。
- `$effect` 只在浏览器跑；服务端不需要副作用，也不会有 `subscribeSurface` 的清理问题。
- `a2ui.mount()` 依赖 `document` 与真实的 `mount()`，只在 `onMount` 或纯浏览器入口里调用。

> 说明：上述写法按 Svelte 5 的 runes / context 语义设计，仓库内的 demo 是纯客户端 SPA，
> 未做 SvelteKit SSR 的端到端实测。

## API

| 导出 | 作用 |
| --- | --- |
| `createA2ui(options)` | `{ store, registry, process, processAsync, mount }` |
| `A2uiProvider` | 注入 `store` / `registry`（props：`store`、`registry`、`renderText`、`children`） |
| `A2uiSurface` | 按 `surfaceId` 渲染一个 surface；props：`onAction`、`placeholder` |
| `ComponentHost` | 递归分发节点；未注册类型按 `unknown-type` 占位 |
| `A2uiSurfaceStore` | 消息处理 + 每个 surface 的节点解析 + 订阅式变更 |
| `defineA2uiComponent({ name, component })` | 声明自定义 catalog 组件 |
| `useA2uiNode(node \| () => node)` | 组件内视图：`values`、`attrs`、`dataAttrs`、`ariaAttrs`、`weightStyle`、`child`、`children`、`set`、`valid`、`errors` |
| `useSurfaceRoot(id \| () => id)` | 订阅某块 surface 的根节点（`{ root }`） |
| `getA2uiContext()` / `provideA2ui()` / `getA2uiDepth()` / `provideA2uiDepth()` | 宿主与自定义组件用的上下文原语 |
| `uiSdkCatalog` / `uiSdkCatalogJson()` / `UI_SDK_CATALOG_ID` | 给渲染器、也给 agent 侧的 catalog |
| `createUiSdkCatalog({ functions, agentFunctions })` | 派生带额外函数的 catalog |
| `toWireMessage(message)` | 把 `onOutbound` 的对象转成 1.0 信封 |
| `ICON_NAMES` / `ICON_PATHS` / `iconPathOf` / `isIconName` | 59 个图标名 → `svgPath` |
| `isSafeMediaUrl` / `safeMediaUrl` | 媒体 scheme 白名单 |

`store.readData(surfaceId, path)` 读 dataModel；`store.subscribeSurface(id, fn)`、
`store.subscribeErrors(fn)`、`store.subscribeOutbound(fn)`、`store.cancelSurfaceCalls(id)`
供非 Svelte 宿主使用。

`renderText` 是上下文里预留的宿主钩子（与 Vue 版同形），当前 `Text` 仍输出纯文本；
接 Markdown 之类的能力要等它真正接入渲染，再在 README 里改口径。

### 与 React 版 API 的对应

| React | Svelte |
| --- | --- |
| `<a2ui.Provider>` | `<A2uiProvider store={a2ui.store} registry={a2ui.registry}>` |
| `<A2uiSurface surfaceId onAction placeholder>` | 同名组件；`placeholder` 是 snippet |
| `useA2uiNode(node)` | `useA2uiNode(() => node)`（传 getter 才能在 prop 变化时重新订阅） |
| `useSurfaceRoot("main")` | `useSurfaceRoot(() => surfaceId)` |
| `a2ui.mount(id, el)`（`createRoot`） | `a2ui.mount(id, el)`（`svelte.mount`） |
| `useState` + `effect` | `$state` + `$effect` |
| `renderText` 返回 `ReactNode` | 无对应项：`renderText` 与 Vue 版一样只是已预留的上下文字段，当前 `Text` 仍输出纯文本 |

## 双向 RPC

A2UI 1.0 的函数有两个执行侧。渲染器本地实现的照旧在本地跑；**本地没有实现的函数，调用会发给 agent**。
这条路要打通，宿主补两件事：一个出站通道，和一份带签名的 catalog。

### 1. 声明「由 agent 执行」的函数

```ts
import { createUiSdkCatalog } from "@ui-sdk-a2ui/svelte"

const catalog = createUiSdkCatalog({
  agentFunctions: [
    {
      name: "lookupCustomer",
      schema: {
        type: "object",
        properties: {
          id: {
            oneOf: [
              { type: "string" },
              // 允许 {"@path": "/customerId"}：只写 string 的话绑定会在静态校验就被拒
              { type: "object", properties: { "@path": { type: "string" } }, required: ["@path"] },
            ],
          },
        },
        required: ["id"],
      },
      returnType: "object",
    },
  ],
})

const a2ui = createA2ui({ catalogs: [catalog], onOutbound: ... })
```

strict 校验认的是**签名**：不声明这个函数，引用它的 `action.functionCall` 会让整条
`updateComponents` 被拒绝（`Unrecognized function`）。声明之后渲染器把它当"远程函数"。

### 2. 出站四类消息

`onOutbound` 收到的是归一后的对象（`A2uiOutboundMessage`），`toWireMessage()` 转成 1.0 信封：

| `type` | 什么时候发 | wire 信封 |
| --- | --- | --- |
| `action` | 控件派发了 event action | `{ version: "1.0", action }` |
| `callAgentFunction` | 本地没实现的函数被调用 | `{ version: "1.0", callAgentFunction: { surfaceId, functionCallId, callFunction } }` |
| `rendererFunctionResponse` | agent 用 `callRendererFunction` 让渲染器跑本地函数后的回执 | `{ version: "1.0", rendererFunctionResponse }` |
| `error` | 校验失败、未知组件等要回报给 agent 的协议错误 | `{ version: "1.0", error }` |

同一个 action 也会进 `onAction`（语义钩子），`onOutbound` 那份是协议原样信封 ——
发送时选一个通道即可，别两头都发。

### 3. 把回执投回来

```ts
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  a2ui.process(message) // agentFunctionResponse 也走 process()
}
```

agent 回 `{ version: "1.0", agentFunctionResponse: { functionCallId, value } }` 结掉挂起的调用：
按钮在等待期间是 pending，回执到了才结束。注意 A2UI 的 action **不返回业务值**，
结果要由 agent 用 `updateDataModel` 写进界面（这也是协议推荐的形态）。

### 4. 反向：agent 让渲染器执行

`callRendererFunction` 用的是渲染器本地函数，函数必须声明 `allowedCallers: "rendererOrAgent"`
（basic catalog 的 14 个函数默认是 `rendererOnly`，只有渲染器自己能调）。回执照样从
`onOutbound` 出去；要等它执行完用 `processAsync()`：

```ts
await a2ui.processAsync([{ version: "1.0", callRendererFunction: { ... } }])
// 需要在用户手势里才允许执行（requiresUserActivation）时：
await a2ui.processAsync(messages, { userActivated: true })
```

同步 `process()` 也能处理 `callRendererFunction`（后台执行），只是不等它结束。

### 5. 失败怎么暴露

- 没有传 `onOutbound` 也没订阅时，远程函数调用**立刻失败**并回报
  `NO_OUTBOUND`，不会让按钮空转 30 秒。
- 超时由 `agentCallTimeoutMs` 控制（默认 30000）。
- 所有 RPC 失败（超时、被取消、传输抛错）都进 `onError`，`deleteSurface` /
  `a2ui.store.cancelSurfaceCalls(id)` 会取消在途调用。

## 当前实现范围

| 状态 | 组件 |
| --- | --- |
| ✅ 已实现（18） | `Text` `Image` `Icon` `Video` `AudioPlayer` `Row` `Column` `List` `Card` `Tabs` `Modal` `Divider` `Button` `TextField` `CheckBox` `ChoicePicker` `Slider` `DateTimeInput` |

catalog 声明的 18 个组件全部有实现；`tests/index.test.ts` 里有一条 parity 断言，
注册表与 catalog 组件名必须一一对应。自定义 catalog 的组件若尚未注册，
渲染时按占位跳过，不会让兄弟节点一起失败；嵌套超过 `MAX_RENDER_DEPTH`（32）时同样只占位。

协议侧当前覆盖：1.0 的消息渲染（`createSurface` / `updateComponents` / `updateDataModel` /
`deleteSurface`）、`@path` / `@call` 求值、`@checks` / `@accessibility`，以及双向 RPC
（`callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error` 回传），
以及渲染器能力声明（`a2ui.store.getRendererCapabilities({ includeInlineCatalogs })` /
`getRendererDataModel()`）与运行时 `addCatalog()`。**未接**的是 v0.9 / v0.9.1 历史协议 ——
需要对接只认 0.9.1 的 agent 时要另开入口。

几处与官方 basic catalog 对齐时的具体取舍：

| 组件 | 落到的 ui-sdk 部件 | 说明 |
| --- | --- | --- |
| `Icon` | 内联 `<svg>` | 协议里是 **59** 个枚举名；枚举 → `path` 表在 `@ui-sdk-a2ui/core` 里；`{ svgPath }` 直传走填充式渲染 |
| `Video` / `AudioPlayer` | 原生 `<video>` / `<audio>` | `url`、`posterUrl` 都要过 scheme 白名单，非法值不生成属性 |
| `Tabs` | `Tabs` + `TabsList/TabsTab/TabsPanel` | `tabs[] = { title, child }`；**选中项是本地视图状态**——协议没有 selected 字段，默认第一个，不写回 dataModel |
| `Modal` | `Dialog` + `DialogBackdrop/DialogContent/DialogClose` | 打开状态同样是本地视图状态；点 `trigger` 子树任意位置即打开，`content` 渲染进弹窗，`@accessibility.label` 落到 `role="dialog"` 上 |
| `TextField` | `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput` | `variant` 决定部件；`obscured` 额外打 `data-agent-secret` |
| `CheckBox` | `Field` + `Checkbox` + `CheckboxIndicator` | `value` 是 `DynamicBoolean`，写回布尔而不是字符串 |
| `ChoicePicker` | `RadioGroup` + `Radio` / `CheckboxGroup` + `Checkbox` | `value` 是 `DynamicStringList`，单选也写回单元素数组；`filterable` 用本地过滤框，不进 dataModel |
| `Slider` | `Slider` + `SliderControl/Track/Indicator/Thumb/Value` | **`steps` 是离散份数**，`step = (max - min) / (steps - 1)` |
| `DateTimeInput` | `DateInput` / `TimeInput` | 三种形态共用一个 ISO 8601 值；`enableDate && enableTime` 用 `DateInput granularity="minute"`，没有走日历弹层 |

`@checks` 一律不翻译成 `required` / `pattern`：web_core 的 binder 在 JS 里求值，
结果以 `isValid` / `validationErrors` 注入，`A2ui*` 表单组件再把它接到 `Field` 的
`invalid` 与 `FieldError` 上。图标名写错这类 **schema 级** 错误过不了校验，
整条 `createSurface` 会被拒绝，这是协议行为，不是渲染兜底能救的。

求值结果还要过一道 `revealOf(validation, touched, value)`（`@ui-sdk-a2ui/core` 提供）：`valid`
不显示；用户没在这个字段写过值、agent 也没预填内容时不显示；其余才给红边与 `errors[0]`。
`touched` 在组件 `set()` 写回时置位，不是 blur。所以一个刚生成、还没人碰过的空表单不会整屏红；
而 agent 预填了非空但不合法的值仍然一出来就提示。节点视图多出 `touched` / `invalid` / `message`，
组件只消费后两个；提交时的整体校验留给 agent。

## 宿主渲染钩子（非协议）

协议里 `Text` 只有 `text`，三个媒体组件也没有"兜底内容"字段，所以这两个开关只能是宿主级的，
agent 看不到。Svelte 侧两个钩子都是**带参数的 snippet**，直接在组件里 `{@render}`：

```svelte
<script lang="ts">
  import { marked } from "marked"
</script>

{#snippet md(text)}<div class="prose">{@html marked.parse(text)}</div>{/snippet}

{#snippet mediaFallback(state)}
  <div class="media-placeholder" data-status={state.status}>{state.description ?? state.variant}</div>
{/snippet}

<A2uiProvider store={a2ui.store} registry={a2ui.registry} renderText={md} renderMediaFallback={mediaFallback}>
  <A2uiSurface surfaceId="main" />
</A2uiProvider>
```

`createA2ui({ renderText, renderMediaFallback })` 也收同一对 snippet，`a2ui.mount()` 挂的
`A2uiStandalone` 会透传下去，与 `<A2uiProvider>` 行为一致。
`state` 是 `{ status: "loading" | "error", variant, description?, node }`，六个适配器用 core 的
`mediaFallbackStateOf()` 派发同一份 payload。约定：

- 原生 `<img>` / `<video>` / `<audio>` 始终留在树里（只是 `hidden`），否则收不到
  `load` / `loadedmetadata` / `error`；
- 配了 `renderMediaFallback` 时，加载中也会显示兜底，而不是先闪一下空的原生元素；
- `renderText` 返回空片段表示这段文本不显示；`renderMediaFallback` 什么都不渲染表示这一态交回原生元素；
- 渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

## 状态同步的三条纪律

1. **所有可编辑值从 dataModel 读**，经 `set(path, value)` 写回。组件不留本地副本，
   于是 agent 的 `updateDataModel` 会直接反映到界面。
2. **字面量属性拿不到 setter**。`useA2uiNode(node).set()` 返回 `false`，
   不会"看起来可写、实际静默丢弃"。
3. **`@checks` 不翻译成 `required` / `pattern`**，统一由 web_core 的 binder 在 JS 里求值。

## catalog：给渲染器，也给 agent

`catalogId` 沿用 A2UI 官方 basic catalog 的 id，agent 侧按官方 schema 生成的 JSON 可以直接投递。

```ts
import { uiSdkCatalog, uiSdkCatalogJson, UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/svelte"

uiSdkCatalogJson() // 可直接写盘 / 放进 prompt 的 catalog 文档
UI_SDK_CATALOG_ID  // "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"
```

catalog 的 schema、id 与落盘文档都由 core 维护（三个适配器共用同一份）；
`@ui-sdk-a2ui/svelte/catalog` 是转发到 core 的兼容入口。

## 自定义组件

```svelte
<!-- A2uiSelect.svelte -->
<script lang="ts">
  import { Select } from "@ui-sdk/svelte/select"
  import type { A2uiNodeProps } from "@ui-sdk-a2ui/svelte"
  import { useA2uiNode } from "@ui-sdk-a2ui/svelte"

  let { node }: A2uiNodeProps = $props()
  const view = useA2uiNode(() => node)
</script>

<Select
  {...view.attrs}
  value={String(view.values.value ?? "")}
  onValueChange={(next) => view.set("value", next)}
/>
```

```ts
import { createA2ui, defineA2uiComponent } from "@ui-sdk-a2ui/svelte"
import A2uiSelect from "./A2uiSelect.svelte"

const a2ui = createA2ui({
  components: [defineA2uiComponent({ name: "Select", component: A2uiSelect })],
})
```

组件实现收到一个 `node` prop，用 `useA2uiNode` 取到：

- `values` 是已解包的属性（绑定已求值）
- `attrs` 是 `aria-*` 与 `data-a2ui-component` 等可直接透传的属性
- `dataAttrs` / `ariaAttrs` 是它的两个子集：表单组件的 `data-a2ui-*` 留在外层容器上做测试与选样式，
  `aria-*` 要挂到真正的控件上，否则可访问名落在一个没有 role 的 `div` 上会失效
- `weightStyle` 是 `weight` 映射出的 `{ flexGrow }`（用 `styleOf()` 转字符串）
- `set("value", next)` 写回 dataModel，返回 `false` 表示该属性是字面量

注意：自定义组件还需要在 catalog 里声明，否则 `createSurface` 会因组件名不在白名单而被拒绝。

## 样式

本包**不注入任何 CSS**，也不绑定 Tailwind。布局用最小内联 flex 样式保证结构正确，
其余视觉由宿主针对 `[data-a2ui-component="..."]` / `data-a2ui-surface` 自己写。
A2UI 1.0 已移除 `theme`，这本来就是渲染方的职责。

协议表达不出来的最小几何由 `@ui-sdk-a2ui/core` 统一给出，六个适配器共用同一份默认值，
换框架不会换间距。每条都是 CSS 变量的兜底值，宿主写一行就能接管或关掉：

| 位置 | 默认值 | 变量 | 为什么必须给 |
| --- | --- | --- | --- |
| `Row` / `Column` / `List` 的 `gap` | `calc(var(--ui-spacing, .25rem) * 3)`，即 12px | `--a2ui-row-gap` / `--a2ui-column-gap` / `--a2ui-list-gap`，再退到 `--a2ui-gap` | 协议只有 `children` / `justify` / `align`，没有 gap，不给就全部紧贴；三者各一档，因为一块界面里它们要的间距往往不同 |
| `Card` 内边距 | `calc(var(--ui-spacing, .25rem) * 4)` | `--a2ui-card-padding` | `Card` 只有 `child` / `weight`，不给就和 `Column` 分不出来 |
| `Card` 描边 / 圆角 | `1px solid var(--ui-border, rgba(0,0,0,.12))` / `var(--ui-radius, .5rem)` | `--a2ui-card-border-width` / `-style` / `-color`、`--a2ui-card-border-radius` | 同上；底色不算几何，留给宿主 |
| 字段错误槽 | 一行正文高（`--ui-font-size × --ui-line-height`） | 跟随 ui-sdk 的字号变量 | `@checks` 实时求值，槽不留高度时提示一出现，字段和整行都会跳 |
| 校验失败的描边 | 数字框与日期 / 时间 / 密码框补 `border-color: var(--ui-destructive)` + 20% 的聚焦环，校验通过即撤掉 | `--a2ui-invalid-border` | 底座的 `number-input-control` 没有 `[data-invalid]` 分支；日期 / 时间 / 密码这类盒子控件有红边，但聚焦时画 4px 实心灰环把 1px 红边盖住。裸 `input` / `textarea` 由部件自己处理，渲染器不碰 |
| `Text` 的 `caption` / 媒体描述 | 小一号字 + `--ui-muted-foreground` | `--a2ui-text-caption-font-size` / `--a2ui-text-caption-color` | 协议只有 `caption` / `body` 两档，部件没有对应的字号档，不补就是正文 |
| `Image` 的六个 `variant` | icon 24 / avatar 40 圆形 / smallFeature 100 / largeFeature 400 / header 200（4px 栅格） | `--a2ui-image-{icon,avatar,small-feature,large-feature,header}-size` | 形态是协议字段；不给尺寸时 `variant: "avatar"` 只会得到一张满宽大图 |
| `Video` 满宽 | `display: block` + `width: 100%` | `--a2ui-video-width` | `<video>` 是 inline 元素、按内在尺寸渲染，比容器窄还会在基线留缝 |
| `Button` 的 `borderless` | 无底、无框、无内边距，文字取 `--ui-primary` | `--a2ui-button-borderless-{padding,border-width,background,color}` | 部件只有 `solid` / `destructive` 两档，没有 `ghost`，映射过去是空操作 |
| `ChoicePicker` 的 `chips` | 底座 `ToggleGroup` + 换行 + 块间间距 | `--a2ui-choicepicker-gap` / `--a2ui-choicepicker-chip-border-radius` | 分段控件是相邻拼接的，换行后首块错位、块与块贴在一起 |

```css
:root {
  --a2ui-gap: 0.5rem;                  /* 三档的统一兜底，默认 12px；设为 0 即全部关掉 */
  --a2ui-row-gap: 0.75rem;             /* 一横排并排的字段之间 */
  --a2ui-column-gap: 1.25rem;          /* 表单里纵向字段组之间 */
  --a2ui-list-gap: 0.25rem;            /* 列表项之间 */
  --a2ui-card-padding: 1rem;
  --a2ui-card-border-color: #e5e7eb;
}
```

三级回退是 `--a2ui-{row,column,list}-gap` → `--a2ui-gap` → 4px 栅格 × 3，写哪一级都行。
其余几种常见构图：

```css
/* 只有按钮的操作行，再紧一档 */
[data-a2ui-component="Row"]:has(> [data-a2ui-component="Button"]) { --a2ui-row-gap: 0.5rem; }

/* 只改一块 surface / 只在卡片内部 */
[data-surface-id="checkout"] { --a2ui-column-gap: 1rem; }
[data-a2ui-component="Card"] > [data-a2ui-component="Column"] { --a2ui-column-gap: 0.75rem; }

/* 全部关掉，自己用相邻兄弟接管 */
:root { --a2ui-gap: 0; }
[data-a2ui-component="Column"] > * + * { margin-top: 1rem; }
```

`Button` 的 `default` / `primary` 完全交给部件（`primary` → `data-variant="solid"`），`chips` 的颜色与
选中态交给 `ToggleGroup` / `Toggle`；渲染器只补部件确实没有的那几档。`borderless` 因此在 `web.css`
里改不动（没有 `ghost` 这一档），只能改 `--a2ui-button-borderless-*`。`Card` 的 `padding` 是内联
样式，`[data-a2ui-component="Card"] { padding: 18px }` **不生效**，要用 `--a2ui-card-padding`。
描边一律写长写 `border-width`：`border` 简写里带 `var()` 时，Chromium 会把整条内联样式丢弃。

**只能走变量**：间距是内联样式，`[data-a2ui-component="Row"] { gap: … }` 这类类选择器赢不了它。
全局换尺度用 `--ui-spacing`（4px 栅格基准），但它同时被 ui-sdk 部件内部使用；固定构图（图标 +
文字、按钮组、表单分组）建议直接做成宿主组件，内部间距写在组件里 —— 完整配方见
`@ui-sdk-a2ui/core` 的 README「最小几何默认值」。

兜底值都锚在 `@ui-sdk/core` 的 `--ui-*` 上（4px 栅格、正文字号、圆角），接不接 web.css 都成立；
描边颜色的兜底只在没引 web.css 时生效，引了就以 `--ui-border` 为准。内联样式的优先级高于
web.css 的类选择器，宿主想完全接管需要同等或更高优先级（含 `!important`）。

错误槽是**常驻**的：没有错误时是一行空白，出现提示只换文本，字段高度与 `align: "center"` 的行
都不重排。`Divider` 与 `Slider` 另有各自的最小几何（`Separator` 官方 unstyled，headless track
高度为 0，不给就完全不可用），同样可按需覆盖；其余组件不含内联视觉。

只有一处与颜色有关，也是唯一的内联视觉：`Button` 把标签包在
`<span data-a2ui-part="label" style="display: contents; color: inherit">` 里，
按钮的前景色由部件决定，标签必须跟着走。`display: contents` 保证这层包装不参与布局。

## 构建产物

`pnpm build` 用 [`@sveltejs/package`](https://svelte.dev/docs/cli/svelte-package) 的
`svelte-package` 把 `src/` 输出到 `dist/`：

```
dist/
  index.js  index.d.ts          # 公共入口（ESM）
  catalog.js  catalog.d.ts      # @ui-sdk-a2ui/svelte/catalog
  *.js  *.d.ts                  # context / install / reactive / inputs / layout / tabs
  *.svelte  *.svelte.d.ts       # 组件源码原样转发，由宿主的 Svelte 插件编译
  components/*.svelte ...
```

要点：

- **依赖全部 external**：`@ui-sdk/core`、`@ui-sdk/svelte`、`svelte` 不会被写进产物，
  宿主里始终只有一份实例、一套 CSS 变量。`@ui-sdk-a2ui/core` 作为正常 dependency 由宿主的包管理器解析。
- `package.json` 的 `main` / `types` / `svelte` / `exports` 都指向 `dist`；源码不随包发布。
- 产物里含 `.svelte` 文件，所以宿主必须能编译 Svelte 组件（Vite + `@sveltejs/vite-plugin-svelte`
  或 SvelteKit）。纯 `tsc` / `esbuild` 的构建链不适用于本包。
- `prepack: pnpm build`：`pnpm pack` 拿到的永远是当前产物。

## 安全边界

- 媒体 URL 走 scheme 白名单：`http:` / `https:` / `data:image|video|audio` 与相对路径，
  其余（含 `javascript:`、`data:text/html`）不渲染。
- 组件名必须在 catalog 与注册表里都声明；catalog 白名单外的 payload 直接回 `error`。
- `@accessibility.label` 同时满足 A2UI 可访问性与 agent bridge 的"每个控件必须有名字"。

## 与 React / Vue 版的关系

三个包共用 `@ui-sdk-a2ui/core`：协议处理、catalog、18 个组件在协议上的语义都在 core 里，
适配器只负责「signals → 框架响应式」和「部件调用方式」。
值转换（`inputs.ts`）、flex 布局（`layout.ts`）和 Tabs 展开（`tabs.ts`）已经统一在
`@ui-sdk-a2ui/core` 里，适配器只保留一层转接（如 `src/layout.ts` 把 kebab-case 转成 camelCase）。

| | Vue | React | Svelte |
| --- | --- | --- | --- |
| 注入 | `app.use(a2ui)` | `<a2ui.Provider>` | `<A2uiProvider>` |
| surface | `<A2uiSurface surface-id>` | `<A2uiSurface surfaceId>` | `<A2uiSurface surfaceId>` |
| 组件内视图 | `useA2uiNode(() => props.node)` | `useA2uiNode(node)` | `useA2uiNode(() => node)` |
| 挂载 | `a2ui.mount(id, el)` | `a2ui.mount(id, el)`（`createRoot`） | `a2ui.mount(id, el)`（`svelte.mount`） |
| 节点属性变更 | `shallowRef` + `effect` | `useState` + `effect` | `$state` + `$effect` |

## 已知缺口

- `Tabs` 没有"默认选中第几页"：协议里没有 selected 字段，始终落在第一页；需要的话由 agent
  把默认页放在第一位，或宿主自己包一层。
- `Modal` 的打开/关闭是本地视图状态，协议没有 `open` 字段；agent 只能通过 trigger 打开，
  无法从消息侧关闭一个已经打开的弹窗。
- v0.9 / v0.9.1 历史协议未接。
- `Tabs` / `Modal` 的"默认页""从消息侧关闭"没有协议字段，见上两条。

## 开发

```bash
pnpm --filter @ui-sdk-a2ui/svelte test
pnpm --filter @ui-sdk-a2ui/svelte typecheck
pnpm --filter @ui-sdk-a2ui/svelte build       # dist: ESM + .d.ts + .svelte
```

仓库里的 `apps/a2ui-svelte-demo` 是完整 playground（四块 surface、表单回写、双向 RPC、
agent bridge、出站消息与错误面板），`pnpm dev:a2ui-svelte-demo` 直接起；它的消费者测试
和本包单测跑的是不同入口（前者用 `dist` 公开入口，后者用 `src`）。

测试跑的是源码（vitest 用 alias 把 core 指回 `src`）；demo 的 `pre*` 钩子只构建本包
（`pnpm --filter @ui-sdk-a2ui/svelte build`），不触发仓库级的 `build:a2ui`。
