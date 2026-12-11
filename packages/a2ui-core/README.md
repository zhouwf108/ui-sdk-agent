# @ui-sdk-a2ui/core

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

A2UI 1.0 的**框架无关核心层**：[`@ui-sdk-a2ui/vue`](https://www.npmjs.com/package/@ui-sdk-a2ui/vue)
的协议实现住在这里，React / Svelte 适配器将来共用同一份。

它做的事：解析 A2UI 消息、维护 surface 与 dataModel、求值 `Dynamic*` 绑定、跑 `@checks`、
派发 action、承载 catalog 与双向 RPC。它**不碰任何框架**，也不渲染任何 DOM ——
组件模板在适配器包里。

```bash
npm install @ui-sdk-a2ui/core
```

给 LLM / agent 用的精简 API 说明见 [`docs/llms.txt`](./docs/llms.txt)。

## 入口

| 导入 | 内容 |
| --- | --- |
| `@ui-sdk-a2ui/core` | `A2uiSurfaceStore`、`ComponentRegistry`、绑定与校验工具、`toWireMessage()`、`A2uiRenderError` |
| `@ui-sdk-a2ui/core/catalog` | `createUiSdkCatalog()`、`uiSdkCatalog`、`uiSdkCatalogJson()`、`UI_SDK_CATALOG_ID` |
| `@ui-sdk-a2ui/core/catalog.json` | basic catalog 的 JSON 文档，给 agent 侧直接加载 |

## 用法（不经过任何 UI 框架）

```ts
import { A2uiSurfaceStore, ComponentRegistry, toWireMessage } from "@ui-sdk-a2ui/core"

const store = new A2uiSurfaceStore({
  registry,
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
  onError: (issue) => console.warn(issue.code, issue.message),
})

store.process([
  { version: "1.0", createSurface: { surfaceId: "main", catalogId: "https://a2ui.org/specification/v1_0/catalog.json" } },
  { version: "1.0", updateComponents: { surfaceId: "main", components: [/* … */] } },
])

const surface = store.getSurface("main")
console.log(surface?.dataModel)
```

适配器负责把 `surface` 的变更桥到自己的响应式系统（Vue 用 `effect` + `shallowRef`）。

## 硬约束

`src/**` 不得 `import "vue"`，也不得引用 `.vue`。core 里有一条源码扫描测试守着这条线：
协议实现只写一遍，适配器只写模板。

## 双向 RPC

出站消息统一归一化为 `A2uiOutboundMessage`（`action` / `callAgentFunction` /
`rendererFunctionResponse` / `error`），宿主用 `toWireMessage()` 转成 1.0 信封发出去。
反方向用 `process()`（后台执行）或 `processAsync()`（可 await、可传 `userActivated`）。
没有出站接收方时，远程调用立刻抛 `NO_OUTBOUND`，不会空等超时。

## 版本

`0.1.0-beta.1` 对应 A2UI **1.0**。0.9 / 0.9.1 未适配。

Apache-2.0。
