# @ui-sdk-a2ui/web

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

把 agent 生成的 **A2UI 1.0** 声明式 JSON 渲染成 [`@ui-sdk/web`](https://ui-sdk.dev) 的自定义元素。

这个适配器**没有框架运行时**：没有 Vue / React / Svelte / Solid / Angular，只有 DOM 与
`<ui-button>` / `<ui-input>` / `<ui-dialog>` 这些自定义元素。适合：

- 纯 HTML / 服务端模板页面（Thymeleaf、Rails、Django、Go template）想直接用 A2UI；
- 已经有自己的状态管理、不想再引入第二个框架的宿主；
- 微前端里「只挂一块 A2UI surface」的场景。

给 LLM / agent 的紧凑集成指南（API 表、RPC 规则、边界）是随包发布的
[`docs/llms.txt`](./docs/llms.txt)。

```ts
import { createA2ui, toWireMessage } from "@ui-sdk-a2ui/web"

const a2ui = createA2ui({
  onAction: (action) => sendToAgent(action),
  onError: (issue) => console.warn(issue.code, issue.message),
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
})

const unmount = a2ui.mount("main", document.getElementById("surface")!)
a2ui.process(messagesFromAgent) // createSurface / updateComponents / updateDataModel / deleteSurface
// 卸载：unmount()
```

## 安装

```bash
pnpm add @ui-sdk-a2ui/web @ui-sdk/web @ui-sdk/core
```

`@ui-sdk/web` 与 `@ui-sdk/core` 是 peer 依赖（`0.1.0-beta.25` 起），由宿主自己装——
自定义元素与协议层只能有一份实例。包入口已经静态 import 了本适配器用到的
`@ui-sdk/web/*` 副作用入口，宿主**不需要**再逐个 import 部件：

```ts
import "@ui-sdk-a2ui/web" // 入口副作用：注册 <ui-button> / <ui-input> / <ui-dialog> …
```

因此 `package.json` 的 `sideEffects` 是 `["./dist/index.js"]`，不是 `false`。
把它改回 `false` 会让 bundler 把这些副作用 import 摇掉，运行时拿到的就是未注册的空标签。

## 公共 API

```ts
const a2ui = createA2ui({
  catalogs,        // 默认 uiSdkCatalog；可传派生 catalog
  components,      // 追加 / 覆盖自定义组件定义
  registry,        // 复用一份注册表（微前端共享时用）
  onAction,        // 语义钩子：控件派发的动作
  onOutbound,      // 传输通道：action / callAgentFunction / rendererFunctionResponse / error
  onError,         // 校验、处理、渲染与 RPC 失败
  agentCallTimeoutMs,
  strict,          // 默认 true
})
```

| 成员 | 说明 |
| --- | --- |
| `store` | `A2uiSurfaceStore`：投递、dataModel 读取、surface 生命周期 |
| `registry` | `ComponentRegistry`：组件名 → `(ctx) => Element` |
| `process(messages)` | 同步投递一条 / 一批 A2UI 消息 |
| `processAsync(messages)` | 等批次里的 `callRendererFunction` 执行完 |
| `mount(surfaceId, el)` | 往 `el` 里挂一个 `div[data-a2ui-surface]`，返回**真正卸载**的函数 |
| `createSurface(surfaceId)` | 返回可自行插入文档的元素（带 `destroy()`） |
| `defineSurfaceElement(tag?)` | 注册一个读 `surface-id` 的自定义元素 |

`mount()` 返回的卸载函数会：取消 surface 与 action 订阅、停止每个节点的 effect、
逆序执行组件注册的清理（例如把已打开的 `<ui-dialog>` 关掉）、把 DOM 摘掉。
只把元素从 DOM 里 remove 掉**不会**释放订阅；请调用卸载函数或 `destroy()`。

一个页面可以有多个 surface；`deleteSurface` 之后该 surface 的 DOM 与内部状态一起清空。

## 纯 HTML 页面

```ts
const a2ui = createA2ui({ onOutbound: … })
a2ui.defineSurfaceElement() // 默认 tag: a2ui-surface
```

```html
<a2ui-surface surface-id="checkout"></a2ui-surface>
```

元素读 `surface-id` 属性（也可用 `element.surfaceId`），默认用本次 `createA2ui()`
的 store / registry；需要换一个渲染器时设置 `element.renderer = otherA2ui`。
同一个 tag 注册两次会抛 `A2uiRenderError` 并说明冲突，不会静默覆盖。
缺少 `surface-id` 或没有渲染器时同样直接抛错，而不是渲染一个空壳。

## 18 个 basic catalog 组件

| 组件 | DOM / 上游元素 |
| --- | --- |
| `Text` | `<span data-variant="body\|caption">` |
| `Image` | 原生 `<img>`，`fit` → `object-fit`，`description` → `alt` |
| `Icon` | 内联 `<svg>`（59 个枚举名，或 `{ svgPath }`） |
| `Video` / `AudioPlayer` | 原生 `<video>` / `<audio>`，URL 过 scheme 白名单 |
| `Row` / `Column` / `List` / `Card` | 布局 `div`（flex / 滚动 / 分组） |
| `Tabs` | `ui-tabs` + `ui-tabs-list/tab/panel` |
| `Modal` | `ui-dialog` + `ui-dialog-backdrop/content/close` |
| `Divider` | `ui-separator` |
| `Button` | `ui-button` + 内部 `<button>`，驱动 A2UI action |
| `TextField` | `ui-field` + `ui-input` / `ui-textarea` / `ui-number-input` / `ui-password-input` |
| `CheckBox` | `ui-field` + `ui-checkbox`（写回布尔） |
| `ChoicePicker` | `ui-field` + `ui-radio-group` / `ui-checkbox-group` |
| `Slider` | `ui-field` + `ui-slider`（`steps` 是离散份数） |
| `DateTimeInput` | `ui-field` + `ui-date-input` / `ui-time-input` |

语义红线与其他适配器一致：

- `data-a2ui-component` / `data-a2ui-state` 留在组件根节点，供测试与宿主选样式；
- `aria-*` 落到真正的控件上（`<ui-button>` 是 `display: contents` 包装，不可访问名不能挂在它上面）；
- A2UI `weight` → `flex-grow`；校验错误用 `<ui-field-error>`；`obscured` 的密码框带 `data-agent-secret`；
- 不写死颜色 / 字体，视觉交给上游元素与宿主 CSS（只有 `Divider` / `Slider` 有最小可操作几何）。

`Tabs` 的选中项与 `Modal` 的打开状态都是**本地视图状态**：协议里没有这两个字段，
不写回 dataModel。本版不做「恢复默认页」与「重新打开已关闭的 Modal」这两个遗留项。

## 响应式模型

每个节点只订阅一次自己的 `node.props`（Preact signals）。节点的属性或绑定的 dataModel
变化时，只重跑该节点自己的 DOM 更新函数；兄弟节点、父节点都不会重绘，也不存在整棵
surface 的虚拟 DOM diff。

```text
A2uiSurface (div[data-a2ui-surface])
└── ComponentHost (根节点)
    └── NodeRuntime ── effect(node.props)
        ├── 该组件的 DOM
        └── ChildList（按 instanceId/type/state 复用子节点）
```

子节点列表只做一层结构比较：`instanceId` + 类型 + 状态都没变就保留原来的 DOM 与订阅，
只有真的换了节点才重建。`Tabs` 的非当前 panel 会卸载内容（与 React 版默认
`keepMounted: false` 一致），所以隐藏页里的 `Video` 不会继续加载。

## 自定义组件

注册表里的 `component` 是一个**同步创建并返回已有 DOM 元素**的渲染函数：

```ts
import { createA2ui, defineA2uiComponent } from "@ui-sdk-a2ui/web"
import type { A2uiComponentContext } from "@ui-sdk-a2ui/web"

function A2uiBadge(ctx: A2uiComponentContext): Element {
  const element = document.createElement("span")
  element.style.display = "inline-flex"

  ctx.watch((view) => {
    // 每次属性变化都会重跑；只改自己这一小段 DOM
    for (const [name, value] of Object.entries(view.attrs)) element.setAttribute(name, value)
    element.textContent = String(view.values.text ?? "")
    element.style.flexGrow = view.weightStyle?.flexGrow ? String(view.weightStyle.flexGrow) : ""
  })

  return element
}

const a2ui = createA2ui({
  components: [defineA2uiComponent({ name: "Badge", component: A2uiBadge })],
})
```

`ctx` 提供：

- `values`：已解包的属性（绑定已求值）
- `attrs` / `dataAttrs` / `ariaAttrs`：可直接透传的属性与两个子集
- `weightStyle`：`weight` → `{ flexGrow }`
- `children()` / `child()`：取子节点；`renderChildren(el)` / `renderChild(el)` 交给适配器渲染
- `set("value", next)`：写回 dataModel，返回 `false` 表示该属性是字面量
- `watch(update)`：注册重绘，注册时立刻执行一次
- `cleanup(dispose)`：注册卸载清理，逆序执行
- `host`：宿主渲染钩子（`renderText` / `renderMediaFallback`），见下一节

**渲染函数必须返回稳定元素**：非法媒体 / 图标名时请隐藏自身并打
`data-a2ui-invalid-media` / `data-a2ui-invalid-icon`，不要换返回另一个节点，
否则 `watch()` 拿不到正确的宿主。自定义组件还需要在 catalog 里声明，否则
`createSurface` 会因组件名不在白名单而被拒绝。

## 宿主渲染钩子（非协议）

协议里 `Text` 只有 `text`，三个媒体组件也没有"兜底内容"字段，所以这两个开关只能是宿主级的，
agent 看不到。本包没有框架运行时，钩子直接返回 DOM 节点或字符串：

```ts
import { marked } from "marked"

const a2ui = createA2ui({
  renderText: (text) => {
    const div = document.createElement("div")
    div.className = "prose"
    div.innerHTML = marked.parse(text) // 宿主自己负责消毒
    return div
  },
  renderMediaFallback: (state) => {
    const div = document.createElement("div")
    div.className = "media-placeholder"
    div.dataset.status = state.status
    div.textContent = state.description ?? state.variant
    return div
  },
})
```

`state` 是 `{ status: "loading" | "error", variant, description?, node }`，六个适配器用 core 的
`mediaFallbackStateOf()` 派发同一份 payload。约定：

- 原生 `<img>` / `<video>` / `<audio>` 始终留在 DOM 里（只是 `hidden`），否则收不到
  `load` / `loadedmetadata` / `error`；返回的节点由适配器插入同一个容器，状态切换时按
  `status + variant + description` 复用同一个节点，不会反复重建；
- 配了 `renderMediaFallback` 时，加载中也会显示兜底，而不是先闪一下空的原生元素；
- 返回 `null` 表示这一态不接管；`renderText` 返回空字符串同样表示不显示；
- 渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

组件作者在自定义组件里可以直接用 `ctx.host.renderText?.(...)` 复用同一份钩子。

## 与官方 `universal/host` 的关系

`@a2ui/web_core@0.18.0` 新增了 Lit-free 的 `@a2ui/web_core/universal/host`，导出
`A2uiWebComponentElement`、`registerUniversalElement`、`bindHostAccessibility`，以及
`getMarkdownRenderer` / `setMarkdownRenderer`。这是官方给「非 Lit 宿主」的契约，本包**有意不采用**：

- `bindHostAccessibility` 的入参是官方 `A2uiWebComponentElement`（`HTMLElement` + `context`），
  而本包的元素接的是 core 的 `ComponentNode`。套过去等于在中间再包一层官方元素模型，无障碍仍要
  按我们自己的属性名映射一遍，收益是零、多一层。
- 无障碍在本包是「catalog 声明 + `ariaAttributesOf()` 一次算完」：`label` / `description` /
  `live` / `hidden` → `aria-*`，六个适配器共用 `a2ui-core` 里同一份实现。换成官方实现会让
  Web Components 成为唯一例外，正好破坏六端一致。
- Markdown 同样不内置：`renderText` 交给宿主。宿主若想用官方的全局渲染器，可以在钩子里调
  `getMarkdownRenderer()`，包本身不承担渲染器体积。

结论：这是**官方提供了、我们选择不用**的一条口径，不是欠账。上游若把 `bindHostAccessibility`
放宽到任意 `HTMLElement`，再重新评估。

## 与 React 版的对应关系

| React | 本包 |
| --- | --- |
| `<a2ui.Provider>` | 不需要；渲染器就是普通对象 |
| `<A2uiSurface surfaceId>` | `a2ui.mount(id, el)` / `a2ui.createSurface(id)` / `<a2ui-surface surface-id>` |
| `useA2uiNode(node)` | `ctx`（`A2uiComponentContext`） |
| `useA2uiContext()` | 直接持有 `a2ui.store` / `a2ui.registry` |
| `useA2uiDepth()` | `ctx.depth` |

React 专属的 hook / context 在 `index.ts` 里由 DOM 等价物取代，因此导出面**不完全相同**：

| 删掉的 React 导出 | 本包对应物 |
| --- | --- |
| `useA2uiNode` / `A2uiNodeView` | `NodeRuntime`（实现 `A2uiComponentContext`） |
| `useSurfaceRoot` | `A2uiSurface`（类）/ `a2ui.createSurface(id)` |
| `useA2uiContext` / `useA2uiDepth` / `A2uiContext` / `A2uiContextValue` | 直接用 `a2ui.store` / `a2ui.registry`；深度用 `ctx.depth` |
| `A2uiNodeProps`（类型） | `A2uiComponentContext` / `A2uiComponentRenderer` / `A2uiStyle` |
| `A2uiSurfaceProps`（类型） | `A2uiSurfaceOptions` / `A2uiSurfaceHostElement` |

新增 `A2uiSurfaceElement`、`defineA2uiSurfaceElement(tag, renderer?)`、`ComponentHost`，
以及 `A2uiRenderer` / `CreateA2uiOptions` 等宿主侧类型；从 core 重导的协议、catalog、
图标、媒体与校验符号与 React 版逐项一致。

## 双向 RPC

`onOutbound` 收到归一后的对象，`toWireMessage()` 转 A2UI 1.0 信封：

| `type` | 什么时候发 | wire 信封 |
| --- | --- | --- |
| `action` | 控件派发了 event action | `{ version: "1.0", action }` |
| `callAgentFunction` | 本地没实现的函数被调用 | `{ version: "1.0", callAgentFunction: {…} }` |
| `rendererFunctionResponse` | agent 用 `callRendererFunction` 让渲染器跑本地函数后的回执 | `{ version: "1.0", rendererFunctionResponse }` |
| `error` | 校验失败、未知组件等要回报给 agent 的协议错误 | `{ version: "1.0", error }` |

`callAgentFunction` 的按钮在等待期间是 pending，agent 回
`agentFunctionResponse` 后才结束；业务结果由 agent 用 `updateDataModel` 写进界面。
`callRendererFunction` 要等执行完用 `processAsync()`；本地函数必须声明
`allowedCallers: "rendererOrAgent"`。没有 `onOutbound` 也没有订阅者时，远程调用立刻以
`NO_OUTBOUND` 失败，不会空转 30 秒。

## 样式与安全

本包**不注入 CSS**，也不绑定 Tailwind；布局用最小内联 flex 样式保证结构正确，
其余视觉由宿主针对 `[data-a2ui-surface]` / `[data-a2ui-component="…"]` 自己写。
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
描边颜色的兜底只在没引 web.css 时生效。内联样式的优先级高于 web.css 的类选择器，宿主想完全接管
需要同等或更高优先级（含 `!important`）。

错误槽是**常驻**的：`<ui-field-error>` 没有错误时保留一行空白，出现提示只换文本，字段高度与
`align: "center"` 的行都不重排，也不再看 `hidden`（`hidden` 走 `display: none`，会把高度折叠）。
`Divider` / `Slider` 另有最小可操作几何（`ui-separator` 默认无视觉，headless slider 轨道高度为 0）。

其余安全约定：

- 媒体 URL 走 scheme 白名单：`http:` / `https:` / `data:image|video|audio` 与相对路径，
  `javascript:` / `data:text/html` 不生成属性；
- 组件名必须在 catalog 与注册表里都声明；
- `@checks` 由 web_core 在 JS 里求值，接到 `<ui-field>` 的 `invalid` 与 `<ui-field-error>` 上；
  但求值结果先过 `revealOf(validation, touched, value)`（core 提供），用户没写过这个字段、
  agent 也没预填内容时不显示 —— 空表单开局不会整屏红，agent 预填了非空但不合法的值仍立刻提示。
  上下文里的 `touched` / `invalid` / `message` 就是这三档，`valid` / `errors` 不变；
- `@accessibility.label` 落到真正的控件或 `role="dialog"` 容器上。

## 限制

- **只支持浏览器 / DOM 环境**。包入口会注册自定义元素，在 Node 里 import 会触碰
  `HTMLElement` / `customElements`；SSR 请输出占位 HTML，在浏览器里再 `mount()`。
- `jsdom` 与真实浏览器存在差异：`attachInternals` 的表单方法、`CSS.escape` /
  `CSS.supports`、Web Animations 都缺，需要测试侧补丁（本包 `src/test-setup.ts` 即是）。
- 关闭已打开的 `Modal`、恢复 `Tabs` 默认页属于已知遗留项，本版不做。
- 同一个 tag 只能注册一次；热更新时请先卸载旧 surface，或换一个 tag。

## 开发

```bash
pnpm --filter @ui-sdk-a2ui/web test
pnpm --filter @ui-sdk-a2ui/web typecheck
pnpm --filter @ui-sdk-a2ui/web build   # dist: ESM（单文件）+ .d.ts
```

仓库里的 `apps/a2ui-web-demo` 是纯 TS + Vite 的 playground（四块 surface、表单回写、
双向 RPC、动作 / 出站日志、agent bridge），
`pnpm --filter @ui-sdk-example/a2ui-web-demo dev` 直接起。

值转换（`inputs.ts`）、flex 布局（`layout.ts`）与 Tabs 展开（`tabs.ts`）已经统一在
`@ui-sdk-a2ui/core` 里；本包只保留 `src/inputs.ts` 一层转接（把 core 的 kebab-case 属性
映射到自定义元素的属性名）。
