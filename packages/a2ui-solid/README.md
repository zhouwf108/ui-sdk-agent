# @ui-sdk-a2ui/solid

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

把 agent 生成的 **A2UI 1.0** 声明式 JSON 渲染成 [`@ui-sdk/solid`](https://ui-sdk.dev) 的部件。
姊妹包：[`@ui-sdk-a2ui/react`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-react#readme) /
[`@ui-sdk-a2ui/vue`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-vue#readme)（同一个协议层）。

只做渲染：生成交给 `@a2ui/agent`，组件交给 `@ui-sdk/solid`，传输交给宿主。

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
pnpm add @ui-sdk-a2ui/solid @ui-sdk/solid @ui-sdk/core solid-js @solidjs/web
```

`@ui-sdk/solid` / `@ui-sdk/core` / `solid-js` / `@solidjs/web` 是 peer 依赖，需要宿主自己装。
Solid 2 把 DOM 渲染器拆到了 `@solidjs/web`，本包同时依赖两者（`solid-js ^2.0.0`、`@solidjs/web ^2.0.0`）。

给 LLM / agent 的紧凑集成指南（API 表、RPC 规则、边界）是随包发布的
[`docs/llms.txt`](./docs/llms.txt)。

## 用法

```tsx
import { render } from "@solidjs/web"
import { A2uiSurface, createA2ui, toWireMessage } from "@ui-sdk-a2ui/solid"

const a2ui = createA2ui({
  // 用户点了带 action 的控件，或本地函数把动作派发回 agent
  onAction: (action) => sendToAgent(action),
  onError: (issue) => console.warn(issue.code, issue.message),
  // 渲染器要发给 agent 的协议消息（action / callAgentFunction / rendererFunctionResponse / error）
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
})

const dispose = render(
  () => (
    <a2ui.Provider>
      <A2uiSurface surfaceId="main" onAction={sendToAgent} />
    </a2ui.Provider>
  ),
  document.getElementById("root")!,
)

// 传输层拿到什么就投什么：一条、一批、SSE 分行解析后的对象都行
socket.onmessage = (event) => a2ui.process(JSON.parse(event.data))

// 卸载：dispose() 同时释放 Solid 树；store 另有 store.dispose()
```

Solid 没有 `app.use`，也没有 React 的 `.Provider`：`a2ui.Provider` 是一个普通组件，
内部用 `createContext` 注入 `{ store, registry }`，`A2uiSurface` 可以放到任意深度
（路由、弹层、微前端子树都行）。

一个页面可以有多个 surface；`deleteSurface` 之后 DOM 与内部状态一起清空。
不在 Solid 树里时，`a2ui.mount("main", el)` 会用 `@solidjs/web` 的 `render()` 挂一个独立 surface
并返回卸载函数。

### Solid 2 的入口设计

组件体在 Solid 里只执行一次，返回「快照值」会把界面冻在首帧。
因此 React 版的 hooks 在这里换成**创建即订阅**的工厂函数，返回的是一组 accessor：

| React | Solid | 说明 |
| --- | --- | --- |
| `useA2uiNode(node)` | `createA2uiNode(() => props.node)` | 订阅节点属性；`values()` / `attrs()` / `set()` 与 React 版同义 |
| `useSurfaceRoot(surfaceId)` | `createSurfaceRoot(() => props.surfaceId)` | 订阅 surface 根节点，`deleteSurface` 后变 `undefined` |

`createA2ui` 的返回值与 React 版完全同名：`{ store, registry, process, processAsync, mount, Provider }`。
`A2uiSurface`（prop `surfaceId`）与 `ComponentHost`（prop `node`）也同名，
所以跨框架对照时只需要替换框架专属的那一层。

### 细粒度响应式

`node.props` 是 Preact signals。`createA2uiNode` 用一次 Preact `effect` 订阅**当前节点**，
把「有新值」记进一个 Solid signal，再让 `createMemo` 在 Solid 的跟踪上下文里同步读属性。
一个节点的 props 变化只会重跑用到它的那几个 DOM 绑定，不会把整个 surface 变成大对象，
也没有深代理。

首帧是同步读的：挂载时 `createMemo` 就拿到真实属性，不会先渲染一层空壳。
`ownedWrite: true` 是给「外部订阅写内部 signal」开的口子 —— Preact 的 effect 可能在
渲染阶段同步触发，默认写入守卫会把它当成非法写入。

## 双向 RPC

A2UI 1.0 的函数有两个执行侧。渲染器本地实现的照旧在本地跑；**本地没有实现的函数，调用会发给 agent**。
这条路要打通，宿主补两件事：一个出站通道，和一份带签名的 catalog。

### 1. 声明「由 agent 执行」的函数

```ts
import { createUiSdkCatalog } from "@ui-sdk-a2ui/solid"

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
按钮在等待期间是 pending，回执到了才结束。A2UI 的 action **不返回业务值**，
结果要由 agent 用 `updateDataModel` 写进界面。

### 4. 反向：agent 让渲染器执行

`callRendererFunction` 用的是渲染器本地函数，函数必须声明 `allowedCallers: "rendererOrAgent"`
（basic catalog 的 14 个函数默认是 `rendererOnly`）。回执照样从 `onOutbound` 出去；
要等它执行完用 `processAsync()`：

```ts
await a2ui.processAsync([{ version: "1.0", callRendererFunction: { ... } }])
// 需要在用户手势里才允许执行（requiresUserActivation）时：
await a2ui.processAsync(messages, { userActivated: true })
```

### 5. 失败怎么暴露

- 没有传 `onOutbound` 也没订阅时，远程函数调用**立刻失败**并回报 `NO_OUTBOUND`。
- 超时由 `agentCallTimeoutMs` 控制（默认 30000）。
- 所有 RPC 失败（超时、被取消、传输抛错）都进 `onError`，`deleteSurface` /
  `a2ui.store.cancelSurfaceCalls(id)` 会取消在途调用。

## 当前实现范围

| 状态 | 组件 |
| --- | --- |
| ✅ 已实现（18） | `Text` `Image` `Icon` `Video` `AudioPlayer` `Row` `Column` `List` `Card` `Tabs` `Modal` `Divider` `Button` `TextField` `CheckBox` `ChoicePicker` `Slider` `DateTimeInput` |

`src/index.test.ts` 有一条 parity 断言，注册表与 catalog 组件名必须一一对应。
自定义 catalog 的组件若尚未注册，渲染时按 `state: "unknown-type"` 占位跳过，
不会让兄弟节点一起失败。

协议侧覆盖与 React 版一致：1.0 的消息渲染（`createSurface` / `updateComponents` /
`updateDataModel` / `deleteSurface`）、`@path` / `@call` 求值、`@checks` / `@accessibility`，
以及双向 RPC（`callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error` 回传），
以及渲染器能力声明（`a2ui.store.getRendererCapabilities({ includeInlineCatalogs })` /
`getRendererDataModel()`）与运行时 `addCatalog()`。**未接**的是 v0.9 / v0.9.1 历史协议。

几处与官方 basic catalog 对齐时的具体取舍：

| 组件 | 落到的 ui-sdk 部件 | 说明 |
| --- | --- | --- |
| `Icon` | 内联 `<svg>` | 协议里是 **59** 个枚举名；枚举 → `path` 表在 `packages/a2ui-core/src/icons.ts`；`{ svgPath }` 直传走填充式渲染 |
| `Video` / `AudioPlayer` | 原生 `<video>` / `<audio>` | `url`、`posterUrl` 都要过 scheme 白名单，非法值不生成属性 |
| `Tabs` | `Tabs` + `TabsList/TabsTab/TabsPanel` | `tabs[] = { title, child }`；**选中项是本地视图状态**，默认第一个，不写回 dataModel |
| `Modal` | `Dialog` + `DialogBackdrop/DialogContent/DialogClose` | 打开状态同样是本地视图状态；点 `trigger` 子树任意位置即打开，`@accessibility.label` 落到 `role="dialog"` 上 |
| `TextField` | `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput` | `variant` 决定部件；`obscured` 额外打 `data-agent-secret` |
| `CheckBox` | `Field` + `Checkbox` + `CheckboxIndicator` | `value` 是 `DynamicBoolean`，写回布尔而不是字符串 |
| `ChoicePicker` | `RadioGroup` + `Radio` / `CheckboxGroup` + `Checkbox` | `value` 是 `DynamicStringList`，单选也写回单元素数组；`filterable` 用本地过滤框 |
| `Slider` | `Slider` + `SliderControl/Track/Indicator/Thumb/Value` | **`steps` 是离散份数**，`step = (max - min) / (steps - 1)` |
| `DateTimeInput` | `DateInput` / `TimeInput` | 三种形态共用一个 ISO 8601 值 |

`@checks` 一律不翻译成 `required` / `pattern`：web_core 的 binder 在 JS 里求值，
结果以 `isValid` / `validationErrors` 注入，`A2ui*` 表单组件再把它接到 `Field` 的
`invalid` 与 `FieldError` 上。

求值结果还要过一道 `revealOf(validation, touched, value)`（`@ui-sdk-a2ui/core` 提供）：`valid`
不显示；用户没在这个字段写过值、agent 也没预填内容时不显示；其余才给红边与 `errors[0]`。
`touched` 在组件 `set()` 写回时置位，不是 blur。所以一个刚生成、还没人碰过的空表单不会整屏红；
而 agent 预填了非空但不合法的值仍然一出来就提示。节点视图多出 `touched()` / `invalid()` /
`message()` 三个访问器，组件只消费后两个；提交时的整体校验留给 agent。

## 宿主渲染钩子（非协议）

协议里 `Text` 只有 `text`，三个媒体组件也没有"兜底内容"字段，所以这两个开关只能是宿主级的，
agent 看不到。Solid 侧钩子返回 `JSX.Element`，随 `createA2ui` 的 options 一起进 context：

```tsx
const a2ui = createA2ui({
  renderText: (text) => <Markdown source={text} />,
  renderMediaFallback: (state) => <MediaPlaceholder state={state} />,
})
```

`state` 是 `{ status: "loading" | "error", variant, description?, node }`，六个适配器用 core 的
`mediaFallbackStateOf()` 派发同一份 payload。约定：

- 原生 `<img>` / `<video>` / `<audio>` 始终留在树里（只是 `hidden`），否则收不到
  `load` / `loadedmetadata` / `error`；
- 配了 `renderMediaFallback` 时，加载中也会显示兜底，而不是先闪一下空的原生元素；
- `renderText` 返回 `null` 表示这段文本不显示；`renderMediaFallback` 返回 `null` 表示这一态交回原生元素；
- 渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

## 状态同步的三条纪律

1. **所有可编辑值从 dataModel 读**，经 `set(path, value)` 写回。组件不留本地副本。
2. **字面量属性拿不到 setter**。`createA2uiNode(...).set()` 返回 `false`，不会静默丢弃。
3. **`@checks` 不翻译成 `required` / `pattern`**，由 binder 在 JS 里求值后注入组件属性。

## 自定义组件

```tsx
import { createA2uiNode, defineA2uiComponent } from "@ui-sdk-a2ui/solid"
import type { A2uiNodeProps } from "@ui-sdk-a2ui/solid"
import { Select } from "@ui-sdk/solid/select"

function A2uiSelect(props: A2uiNodeProps) {
  const view = createA2uiNode(() => props.node)

  return (
    <Select
      {...view.attrs()}
      value={String(view.values().value ?? "")}
      onValueChange={(next) => view.set("value", next)}
    />
  )
}

const a2ui = createA2ui({
  components: [defineA2uiComponent({ name: "Select", component: A2uiSelect })],
})
```

组件实现收到一个 `node` prop，用 `createA2uiNode` 取到：

- `values()` 是已解包的属性（绑定已求值）
- `attrs()` 是 `aria-*` 与 `data-a2ui-component` 等可直接透传的属性
- `dataAttrs()` / `ariaAttrs()` 是它的两个子集：表单组件的 `data-a2ui-*` 留在外层容器上做测试与选样式，
  `aria-*` 要挂到真正的控件上
- `set("value", next)` 写回 dataModel，返回 `false` 表示该属性是字面量

Solid 的 JSX spread 是响应式的（编译成 `spread(el, () => obj)`），所以
`{...view.attrs()}` 会随 props 更新，不需要手动包 effect。

自定义组件还需要在 catalog 里声明，否则 `createSurface` 会因组件名不在白名单而被拒绝。

## 产物与构建

`pnpm --filter @ui-sdk-a2ui/solid build` 产出：

```
dist/index.js      ESM，JSX 已由 @solidjs/vite-plugin 编译
dist/index.d.ts    类型声明（tsc --emitDeclarationOnly）
dist/catalog.js    只做 re-export 的兼容入口
dist/catalog.d.ts
```

`@ui-sdk/core`、`@ui-sdk/solid`、`solid-js`、`@solidjs/web` 与 `@ui-sdk-a2ui/core`
全部 external，绝不打包进产物 —— 宿主只能有一份 solid-js（否则 signal / owner 分裂），
部件实例也必须与宿主共享。

`package.json` 的 `exports` 同时提供 `solid` 与 `default` 条件，都指向同一份 ESM 产物；
SSR 时请由宿主 bundler 解析到自己的服务端构建（本包不单独发 `server` 入口）。

## 已知工具链限制

- **`RUN_WITH_ANCESTOR_OWNER` 开发告警**：来自 `@ui-sdk/solid` 内部
  （`use-primitive.jsx` 的 `rootScope` / `runWithOwner`），直接渲染一个 `<Button>` 也会出现。
  它不影响渲染结果，本包无法在上游修复；等上游调整 owner 后再消失。
- **jsdom 下的弹窗**：jsdom 没有 Popover API，dialog 内容按 UA 样式不可见。
  测试用 `[role="dialog"]` / `data-a2ui-part="close"` 等 DOM 钩子断言，不依赖可见性。
- **Solid 2 的 `Show` / `Switch`**：回调体不是跟踪作用域，在回调体顶部读 accessor 会把值冻在首帧。
  本包统一用 `keyed` + 子组件承接普通值（见 `ComponentHost.tsx` 的注释）。
- **样式必须 kebab-case**：`element.style.setProperty` 会丢弃驼峰键，内联几何样式全部写成
  `flex-grow` / `min-width` 这种形式。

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

`Button` 把标签包在 `<span data-a2ui-part="label" style="display: contents; color: inherit">` 里，
让标签跟随按钮前景色；`display: contents` 保证这层包装不参与布局。

## 安全边界

- 媒体 URL 走 scheme 白名单：`http:` / `https:` / `data:image|video|audio` 与相对路径，
  其余（含 `javascript:`、`data:text/html`）不渲染。
- 组件名必须在 catalog 与注册表里都声明；catalog 白名单外的 payload 直接回 `error`。
- `@accessibility.label` 同时满足 A2UI 可访问性与 agent bridge 的"每个控件必须有名字"。
- 密码框带 `data-agent-secret`，agent bridge 不会把明文读进快照。

## 与 React / Vue 版的关系

三个包共用 `@ui-sdk-a2ui/core`：协议处理、catalog、18 个组件在协议上的语义都在 core 里，
适配器只负责「signals → 框架响应式」和「部件调用方式」。
值转换（`inputs.ts`）、flex 布局（`layout.ts`）和 Tabs 展开（`tabs.ts`）已经统一在 core 里，
适配器只保留一层薄转接。

| | Vue | React | Solid |
| --- | --- | --- | --- |
| 注入 | `app.use(a2ui)` | `<a2ui.Provider>` | `<a2ui.Provider>`（context） |
| surface | `<A2uiSurface surface-id>` | `<A2uiSurface surfaceId>` | `<A2uiSurface surfaceId>` |
| 组件内视图 | `useA2uiNode(() => props.node)` | `useA2uiNode(node)` | `createA2uiNode(() => props.node)` |
| 挂载 | `a2ui.mount(id, el)` | `a2ui.mount(id, el)` | `a2ui.mount(id, el)`（`@solidjs/web` `render`） |
| 节点属性变更 | `shallowRef` + `effect` | `useState` + `effect` | signal + `createMemo` + Preact `effect` |

## 开发

```bash
pnpm --filter @ui-sdk-a2ui/solid test
pnpm --filter @ui-sdk-a2ui/solid typecheck
pnpm --filter @ui-sdk-a2ui/solid build       # dist: ESM + .d.ts
```

仓库里的 `apps/a2ui-solid-demo` 是完整 playground（四块 surface、表单回写、双向 RPC、
agent bridge），`pnpm dev:a2ui-solid-demo` 直接起；它的消费者测试和本包单测跑的是不同入口
（前者用 `dist` 公开入口，后者用 `src`）。

本包发 `dist`（`main` / `types` / `exports` 指向产物），源码不随包发布；
`prepack` 会先跑一次 `build`，`pnpm pack` 拿到的永远是当前产物。
