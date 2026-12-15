# @ui-sdk-a2ui/angular

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

把 agent 生成的 **A2UI 1.0** 声明式 JSON 渲染成 [`@ui-sdk/angular`](https://ui-sdk.dev) 的部件。
姊妹包：[`@ui-sdk-a2ui/react`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-react#readme) /
[`@ui-sdk-a2ui/vue`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-vue#readme) /
[`@ui-sdk-a2ui/svelte`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-svelte#readme) /
[`@ui-sdk-a2ui/solid`](https://github.com/zhouwf108/ui-sdk-agent/tree/main/packages/a2ui-solid#readme)（同一个协议层）。

只做渲染：生成交给 `@a2ui/agent`，组件交给 `@ui-sdk/angular`，传输交给宿主。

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
pnpm add @ui-sdk-a2ui/angular @ui-sdk/angular @ui-sdk/core @angular/core
```

`@ui-sdk/angular` / `@ui-sdk/core` / `@angular/core` 是 peer 依赖，需要宿主自己装（Angular ≥ 22）。

给 LLM / agent 的紧凑集成指南（API 表、RPC 规则、边界）是随包发布的
[`docs/llms.txt`](./docs/llms.txt)。

## 用法

```ts
// main.ts
import { provideZonelessChangeDetection } from "@angular/core"
import { bootstrapApplication } from "@angular/platform-browser"
import { provideA2ui } from "@ui-sdk-a2ui/angular"
import { App } from "./app"

bootstrapApplication(App, {
  providers: [provideA2ui({ onOutbound, onError }), provideZonelessChangeDetection()],
})
```

```ts
// app.ts —— 组件是 standalone 的，`a2ui-surface` 直接进 `imports`
import { Component } from "@angular/core"
import { A2uiSurface, toWireMessage } from "@ui-sdk-a2ui/angular"

@Component({
  selector: "app-root",
  imports: [A2uiSurface],
  template: `<a2ui-surface surfaceId="main" (action)="onAction($event)" />`,
})
export class App {
  onAction(action: unknown) {
    socket.send(JSON.stringify(toWireMessage({ type: "action", action } as never)))
  }
}
```

渲染器也可以先建好再交给注入器：

```ts
const a2ui = createA2ui({ catalogs: [demoCatalog], onAction, onOutbound })
bootstrapApplication(App, { providers: [provideA2ui(a2ui)] })

// 传输层拿到什么就投什么
socket.onmessage = (event) => a2ui.process(JSON.parse(event.data))
```

`A2uiSurface` 的 `surfaceId` 是 signal input，换 id 会重新订阅；surface 还没有根节点时渲染
投影内容（`<a2ui-surface><p>加载中…</p></a2ui-surface>`，等价于 React 版的 `placeholder`）。

## API

| 导出 | 作用 |
| --- | --- |
| `provideA2ui(options \| renderer)` | `EnvironmentProviders`，把 `{ store, registry }` 交给组件树 |
| `createA2ui(options)` | `{ store, registry, provide, process, processAsync, mount }` |
| `A2uiSurface` | `<a2ui-surface [surfaceId]>`，`(action)` 输出每个 action |
| `ComponentHost` | `<a2ui-node [node]>`，按注册表用 `createComponent` 创建真实组件实例 |
| `A2uiSurfaceStore` | 消息处理器 + 每个 surface 一棵 `NodeResolver`，变更走订阅 |
| `defineA2uiComponent({ name, component })` | 声明自定义 catalog 组件 |
| `useA2uiNode(node)` / `useSurfaceRoot(id)` | 组件侧桥接：返回 signal 视图，在字段初始化里调用 |
| `injectA2uiContext()` / `injectA2uiDepth()` | 取上下文与递归深度 |
| `uiSdkCatalog` / `uiSdkCatalogJson()` / `UI_SDK_CATALOG_ID` | 渲染器与 agent 侧共用的 catalog |
| `createUiSdkCatalog({ functions, agentFunctions })` | 派生带额外函数声明的 catalog |
| `toWireMessage(message)` | 把 `onOutbound` 的载荷转成 1.0 信封 |

宿主侧的读取入口：`store.readData(surfaceId, path)`、`store.subscribeSurface(id, fn)`、
`store.subscribeActions(fn)`、`store.subscribeErrors(fn)`、`store.subscribeOutbound(fn)`、
`store.cancelSurfaceCalls(id)`。

## 双向 RPC

渲染器本地没实现的函数会发给 agent。函数要在 catalog 里声明签名，否则严格校验会拒绝整条
`updateComponents`：

```ts
const catalog = createUiSdkCatalog({
  agentFunctions: [{ name: "lookupCustomer", schema: { type: "object" }, returnType: "object" }],
})
```

`onOutbound` 带四种消息，各自对应一个 1.0 信封：

| `type` | 触发时机 | 信封 |
| --- | --- | --- |
| `action` | 带 action 的控件被操作 | `{ version: "1.0", action }` |
| `callAgentFunction` | 调用了本地没实现的函数 | `{ version: "1.0", callAgentFunction }` |
| `rendererFunctionResponse` | 本地跑完了 `callRendererFunction` | `{ version: "1.0", rendererFunctionResponse }` |
| `error` | 需要报告给 agent 的协议错误 | `{ version: "1.0", error }` |

回执用 `a2ui.process({ version: "1.0", agentFunctionResponse: { functionCallId, value } })`。
action 本身不带业务返回值，结果由 agent 用 `updateDataModel` 写回。

## 渲染方式与构建

- 库是**预编译（AOT）**的：模板在发布时就编译好了，宿主不需要 JIT，也不需要 `@angular/compiler` 参与运行。
  消费方正常的 Angular 构建链（`ng build`、Analog + Vite 等）即可。
- 动态节点用 `ViewContainerRef.createComponent` 创建真实组件实例，不用 `innerHTML` 拼 DOM；
  递归深度通过按层缓存的环境注入器传递。
- `mount(surfaceId, el)`（非 Angular 壳层用）会按需 `import("@angular/platform-browser")` 起一个独立应用，
  这是本包唯一按需加载的依赖。
- zoneless 与 zone.js 两种变更检测都能用：桥接层把 Preact signals 的变化写进 Angular signal，
  不依赖 zone 打补丁。

## 映射要点（写 agent 的人需要知道）

| A2UI | 部件 | 说明 |
| --- | --- | --- |
| `Icon.name` | 内联 `<svg>` | 59 个枚举名；未知名字是 schema 错误，整条 `createSurface` 会被拒绝 |
| `Icon.name = { svgPath }` | `<path fill>` | 填充式路径，按 24×24 viewBox |
| `TextField.variant` | `Input` / `Textarea` / `NumberInput` / `PasswordInput` | `value` 永远是字符串，`variant: "number"` 也是 |
| `CheckBox.value` | `DynamicBoolean` | 写回真实布尔值 |
| `ChoicePicker.value` | `DynamicStringList` | 单选写 `["value"]`，不是 `"value"` |
| `Slider.steps` | 离散份数 | `step = (max - min) / (steps - 1)`；`steps < 2` 表示连续 |
| `DateTimeInput` | `DateInput` / `TimeInput` | 一个 ISO 8601 字符串；日期+时间用 `granularity="minute"` |
| `Divider.axis` | `Separator` | `vertical` 需要父容器有高度 |
| `Tabs.tabs[]` | `Tabs` + `TabsList/TabsTab/TabsPanel` | `{ title, child }` 对；协议里没有选中下标，首个标签默认选中 |
| `Modal.trigger` / `.content` | `Dialog` + `DialogContent` | 打开态是视图状态；`@accessibility.label` 作为弹窗可访问名 |

## 状态规则

1. 所有可编辑值都从 dataModel 读、经 `set(path, value)` 写回，组件不保留本地副本。
2. 字面量属性没有 setter：`set()` 返回 `false`，部件保持原值。
3. `@checks` 由 web_core 的绑定器求值，不翻译成 `required` / `pattern`；结果通过
   `isValid` / `validationErrors` 进 `Field` + `FieldError`。

## 样式

不注入 CSS、不要求 Tailwind。布局只用最小的内联 flex。其余样式请针对
`[data-a2ui-component="..."]` / `[data-a2ui-surface]` 选择器，或引入 `@ui-sdk/core/web.css` 拿默认外观。
`Divider` 和 `Slider` 带最小内联几何（上游部件是无头原语，不给几何就没法用），可按需覆盖。

## 宿主渲染钩子（非协议）

协议里 `Text` 只有 `text`，三个媒体组件也没有"兜底内容"字段，所以这两个开关只能是宿主级的，
agent 看不到。Angular 侧钩子返回 `TemplateRef`，模板用 `$implicit`（模板里写 `let-text` /
`let-state`）拿到文本或状态：

```ts
import { Component, TemplateRef, ViewChild } from "@angular/core"
import { createA2ui } from "@ui-sdk-a2ui/angular"
import type { A2uiMediaFallbackState } from "@ui-sdk-a2ui/core"

@Component({
  selector: "app-root",
  template: `
    <ng-template #md let-text><div class="prose" [innerHTML]="toHtml(text)"></div></ng-template>
    <ng-template #media let-state>
      <div class="media-placeholder" [attr.data-status]="state.status">
        {{ state.description ?? state.variant }}
      </div>
    </ng-template>
    <a2ui-surface surfaceId="main" />
  `,
})
export class AppComponent {
  @ViewChild("md", { static: true }) md!: TemplateRef<{ $implicit: string }>
  @ViewChild("media", { static: true }) media!: TemplateRef<{ $implicit: A2uiMediaFallbackState }>

  // 回调在渲染时才取模板，因此字段初始化顺序不影响
  readonly a2ui = createA2ui({
    renderText: () => this.md,
    renderMediaFallback: () => this.media,
  })
}
```

`state` 是 `{ status: "loading" | "error", variant, description?, node }`，六个适配器用 core 的
`mediaFallbackStateOf()` 派发同一份 payload。约定：

- 原生 `<img>` / `<video>` / `<audio>` 始终留在模板里（只是 `hidden`），否则收不到
  `load` / `loadedmetadata` / `error`；
- 配了 `renderMediaFallback` 时，加载中也会显示兜底，而不是先闪一下空的原生元素；
- 返回 `null` 表示这一态不接管：`renderText` 隐藏这段文本，`renderMediaFallback` 交回原生元素；
- 渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

## 已知缺口

- 协议里的视图状态还没有字段：agent 不能指定 Tabs 默认页，也不能关闭已打开的 Modal。
- v0.9 / v0.9.1 历史协议未接。
