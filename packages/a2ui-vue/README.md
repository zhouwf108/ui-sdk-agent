# @ui-sdk-a2ui/vue

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

把 agent 生成的 **A2UI 1.0** 声明式 JSON 渲染成 [`@ui-sdk/vue`](https://ui-sdk.dev) 的部件。

只做渲染：生成交给 `@a2ui/agent`，组件交给 `@ui-sdk/vue`，传输交给宿主。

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
`src/agent.test.ts` 用四条用例把这条边界锁住了，含 `act` 写回 dataModel。

## 安装

```bash
pnpm add @ui-sdk-a2ui/vue @ui-sdk/vue @ui-sdk/core vue
```

`@ui-sdk/vue` / `@ui-sdk/core` / `vue` 是 peer 依赖，需要宿主自己装。

给 LLM / agent 的精简接入说明（API 表、RPC 规则、边界）见 [`docs/llms.txt`](./docs/llms.txt)，
随包发布。

## 用法

```ts
import { createA2ui, toWireMessage } from "@ui-sdk-a2ui/vue"

const a2ui = createA2ui({
  // 用户点了带 action 的控件，或本地函数把动作派发回 agent
  onAction: (action) => sendToAgent(action),
  onError: (issue) => console.warn(issue.code, issue.message),
  // 渲染器要发给 agent 的协议消息（action / callAgentFunction / rendererFunctionResponse / error）
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
})

app.use(a2ui)

// 传输层拿到什么就投什么：一条、一批、SSE 分行解析后的对象都行
socket.onmessage = (event) => a2ui.process(JSON.parse(event.data))
```

```vue
<template>
  <A2uiSurface surface-id="main" @action="sendToAgent" />
</template>
```

一个页面可以有多个 surface；`deleteSurface` 之后 DOM 与内部状态一起清空。
不用 Vue 插件时，`a2ui.mount("main", el)` 会挂一个独立的 app 并返回卸载函数。

## 双向 RPC

A2UI 1.0 的函数有两个执行侧。渲染器本地实现的照旧在本地跑；**本地没有实现的函数，调用会发给 agent**。
这条路要打通，宿主补两件事：一个出站通道，和一份带签名的 catalog。

### 1. 声明「由 agent 执行」的函数

```ts
import { createUiSdkCatalog } from "@ui-sdk-a2ui/vue"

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

catalog 声明的 18 个组件与 14 个函数现在全部有实现；`src/index.test.ts` 里有一条
parity 断言，注册表与 catalog 组件名必须一一对应。自定义 catalog 的组件若尚未注册，
渲染时按占位跳过，不会让兄弟节点一起失败。

协议侧当前覆盖：1.0 的消息渲染（`createSurface` / `updateComponents` / `updateDataModel` /
`deleteSurface`）、`@path` / `@call` 求值、`@checks` / `@accessibility`，双向 RPC
（`callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error` 回传），
以及渲染器能力声明（`a2ui.store.getRendererCapabilities({ includeInlineCatalogs })` /
`getRendererDataModel()`）与运行时 `addCatalog()`。**未接**的是 v0.9 / v0.9.1 历史协议 ——
需要对接只认 0.9.1 的 agent 时要另开入口。

几处与官方 basic catalog 对齐时的具体取舍：

| 组件 | 落到的 ui-sdk 部件 | 说明 |
| --- | --- | --- |
| `Icon` | 内联 `<svg>` | 协议里是 **59** 个枚举名（不是文档常写的 64），枚举 → `path` 表在 `packages/a2ui-core/src/icons.ts`；`{ svgPath }` 直传走填充式渲染 |
| `Video` / `AudioPlayer` | 原生 `<video>` / `<audio>` | `url`、`posterUrl` 都要过 scheme 白名单，非法值不生成属性 |
| `Tabs` | `Tabs` + `TabsList/TabsTab/TabsPanel` | `tabs[] = { title, child }`，子节点藏在对象数组里；**选中项是本地视图状态**——协议没有 selected 字段，默认第一个，不写回 dataModel |
| `Modal` | `Dialog` + `DialogBackdrop/DialogContent/DialogClose` | 打开状态同样是本地视图状态；点 `trigger` 子树任意位置即打开，`content` 渲染进弹窗，`@accessibility.label` 落到 `role="dialog"` 上 |
| `TextField` | `Field` + `Input` / `Textarea` / `NumberInput` / `PasswordInput` | `variant` 决定部件；`obscured` 额外打 `data-agent-secret` |
| `CheckBox` | `Field` + `Checkbox` + `CheckboxIndicator` | `value` 是 `DynamicBoolean`，写回布尔而不是字符串 |
| `ChoicePicker` | `RadioGroup` + `Radio` / `CheckboxGroup` + `Checkbox` | `value` 是 `DynamicStringList`，单选也写回单元素数组；`filterable` 用本地过滤框，不进 dataModel |
| `Slider` | `Slider` + `SliderControl/Track/Indicator/Thumb/Value` | **`steps` 是离散份数**，`step = (max - min) / (steps - 1)` |
| `DateTimeInput` | `DateInput` / `TimeInput` | 三种形态共用一个 ISO 8601 值；`enableDate && enableTime` 用 `DateInput granularity="minute"`，没有走日历弹层 |

`@checks` 一律不翻译成 `required` / `pattern`：web_core 的 binder 在 JS 里求值，
结果以 `isValid` / `validationErrors` 注入，`A2ui*` 表单组件再把它接到 `Field` 的
`invalid` 与 `FieldError` 上。图标名写错这类 **schema 级** 错误过不了校验，
整条 `createSurface` 会被拒绝（`strict` 与 `relaxed` 都一样），这是协议行为，不是渲染兜底能救的。

求值结果还要过一道 `revealOf(validation, touched, value)`（`@ui-sdk-a2ui/core` 提供）：`valid`
不显示；用户没在这个字段写过值、agent 也没预填内容时不显示；其余才给红边与 `errors[0]`。
`touched` 在组件 `set()` 写回时置位，不是 blur。所以一个刚生成、还没人碰过的空表单不会整屏红；
而 agent 预填了非空但不合法的值（比如 `"ab"` 撞上 `min: 4`）仍然一出来就提示。提交时的整体
校验不归渲染器，agent 手里有完整 dataModel，自己判断。

## 宿主渲染钩子（非协议）

协议里 `Text` 只有 `text`，`Image` / `Video` / `AudioPlayer` 也没有"兜底内容"字段，所以这两个
开关只能是宿主级的，agent 看不到：

```ts
import { h } from "vue"

const a2ui = createA2ui({
  // 典型用法：Markdown
  renderText: (text) => h("div", { innerHTML: marked.parse(text) }),
  // 加载中 / 失败时替代原生媒体元素
  renderMediaFallback: (state) => h(MediaPlaceholder, { state }),
})
```

`state` 是 `{ status: "loading" | "error", variant, description?, node }`，六个适配器用 core 的
`mediaFallbackStateOf()` 派发同一份 payload。约定：

- 原生 `<img>` / `<video>` / `<audio>` 始终留在文档里（只是 `hidden`），否则收不到
  `load` / `loadedmetadata` / `error`；
- 配了 `renderMediaFallback` 时，加载中也会显示兜底，而不是先闪一下空的原生元素；
- `renderText` 返回 `null` 表示这段文本不显示；`renderMediaFallback` 返回 `null` 表示这一态交回原生元素；
- 渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

## 状态同步的三条纪律

1. **所有可编辑值从 dataModel 读**，经 `set(path, value)` 写回。组件不留本地副本，
   于是 agent 的 `updateDataModel` 会直接反映到界面。
2. **字面量属性拿不到 setter**。`useA2uiNode(...).set()` 返回 `false`，
   不会"看起来可写、实际静默丢弃"。
3. **`@checks` 不翻译成 `required` / `pattern`**。web_core 的 binder 在 JS 里求值
   （`regex` 是受限方言），结果以 `isValid` / `validationErrors` 注入组件属性。

## catalog：给渲染器，也给 agent

`catalogId` 沿用 A2UI 官方 basic catalog 的 id，agent 侧按官方 schema 生成的 JSON 可以直接投递。

```ts
import { uiSdkCatalog, uiSdkCatalogJson, UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core/catalog"

uiSdkCatalogJson() // 可直接写盘 / 放进 prompt 的 catalog 文档
UI_SDK_CATALOG_ID  // "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"
```

`packages/a2ui-core/src/catalog/ui-sdk.v1.json` 是同一份文档的落盘版本，由
`pnpm --filter @ui-sdk-a2ui/core catalog:build` 生成；测试里有 parity 校验，
防止 schema 与实现漂移。`@ui-sdk-a2ui/vue/catalog` 仍可用，是转发到 core 的兼容入口。

## 自定义组件

```ts
import { defineA2uiComponent } from "@ui-sdk-a2ui/vue"
import SelectImpl from "./SelectImpl.vue"

const A2uiSelect = defineA2uiComponent({
  name: "Select",
  component: SelectImpl,
})

const a2ui = createA2ui({ components: [A2uiSelect] })
```

组件实现收到一个 `node` prop，用 `useA2uiNode(() => props.node)` 取到：

```ts
const {
  values, attrs, dataAttrs, ariaAttrs, weightStyle, child, children, set,
  touched, invalid, message, valid, errors,
} = useA2uiNode(() => props.node)
```

- `values` 是已解包的属性（绑定已求值）
- `attrs` 是 `aria-*` 与 `data-a2ui-component` 等可直接透传的属性
- `dataAttrs` / `ariaAttrs` 是它的两个子集：表单组件的 `data-a2ui-*` 留在外层容器上做测试与选样式，
  `aria-*` 要挂到真正的控件上，否则可访问名落在一个没有 role 的 `div` 上会失效
- `set("value", next)` 写回 dataModel，返回 `false` 表示该属性是字面量
- `touched` 表示用户在这个字段上写过值（`set()` 置位），`invalid` / `message` 是过了
  `revealOf()` 的最终结果：空字段开局是 `undefined`，写过或 agent 预填了内容才给红边与文案；
  `valid` / `errors` 是 web_core 的原始求值结果，需要自己判断时用它们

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
高度为 0，不给就完全不可用），同样可按需覆盖；其余组件不含内联视觉，`data-slot` / `data-*`
钩子全部留给 web.css 或宿主 CSS。

`Tabs` 与 `Modal` 连内联几何都没有：标签页与弹窗都是 `button` / `div`，UA 样式已可用，
选中态与打开态分别由 ui-sdk 的 `data-selected` / `data-open` 表达。
它们不像 `Divider` / `Slider` 那样"不给样式就不可用"，所以一条内联样式都不写。

只有一处与颜色有关，也是唯一的内联视觉：`Button` 把标签包在
`<span data-a2ui-part="label" style="display: contents; color: inherit">` 里。
按钮的前景色由部件决定（`data-variant="solid"` 是深底浅字），标签必须跟着走——
宿主因此**不需要**为「按钮里的文字/图标」再写 `color: inherit` 选择器，
只需给容器定颜色即可。`display: contents` 保证这层包装不参与布局。

## 安全边界

- 媒体 URL 走 scheme 白名单：`http:` / `https:` / `data:image|video|audio` 与相对路径，
  其余（含 `javascript:`、`data:text/html`）不渲染。
- 组件名必须在 catalog 与注册表里都声明；catalog 白名单外的 payload 直接回 `error`。
- `@accessibility.label` 同时满足 A2UI 可访问性与 agent bridge 的"每个控件必须有名字"。

## 依赖说明

硬依赖分两层：本包依赖 `@ui-sdk-a2ui/core`（协议层），core 再依赖
`@a2ui/web_core`（包版本 0.18，对应协议 1.0）。
web_core 自带 `lit` / `zod` / `@preact/signals-core` 等传递依赖：core 只 import 用得到的子入口，
并声明 `sideEffects: false`，宿主 bundler 可以摇掉未用部分。
`packages/a2ui-core/src/adapter.ts` 是唯一接触 web_core 的文件，升级只改这一处。

## 开发

```bash
pnpm --filter @ui-sdk-a2ui/core test
pnpm --filter @ui-sdk-a2ui/core typecheck
pnpm --filter @ui-sdk-a2ui/core build      # dist: ESM + .d.ts
pnpm --filter @ui-sdk-a2ui/vue test
pnpm --filter @ui-sdk-a2ui/vue typecheck
pnpm --filter @ui-sdk-a2ui/vue build       # dist: ESM + .d.ts
pnpm --filter @ui-sdk-a2ui/core catalog:build
```

两个包都发 `dist`（`main` / `types` / `exports` 指向产物），源码不随包发布；
`prepack` 会先跑一次 `build`，`pnpm pack` 拿到的永远是当前产物。
测试跑的是源码（`a2ui-vue` 的 vitest 用 alias 把 core 指回 `src`），
`apps/a2ui-vue-demo` 的消费者测试跑的是 tarball 里的 `dist`——两边都覆盖到。

协议层已经拆到 `packages/a2ui-core`（`@ui-sdk-a2ui/core`），Vue 层只剩
`src/**`。core 的测试里有一条源码扫描：`packages/a2ui-core/src/**` 不得出现
`from "vue"` 或 `.vue` 引用。React / Svelte 适配器直接依赖同一个 core，
设计见 [`docs/a2ui-vue-plan.md`](../../docs/a2ui-vue-plan.md) §11。
