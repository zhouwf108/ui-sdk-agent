# @ui-sdk-a2ui/vue 实现计划

> 状态：**M3 已完成**（2026-12-09）。18/18 个 basic catalog 组件可渲染。
> **消费者验证已完成**：`apps/a2ui-vue-demo` 7 条冒烟（workspace 软链 + 包公开入口 `dist`）；
> 发版形态由 `pnpm check:consumer` 在仓库外装 tarball 验证（SSR 渲染 + `.d.ts`），见 §12。
> **已拆包**（2026-12-10）：协议层移至 `packages/a2ui-core`（`@ui-sdk-a2ui/core`），本包只保留 Vue 适配层。
> **双向 RPC 已接**（2026-12-10）：`callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error` 回传，见 §12.6。
> **发布形态已改**（2026-12-10）：两个包都出 `dist`（JS + `.d.ts`），`main` / `types` / `exports` 指向产物，
> 补了 `repository` / `LICENSE` / `CHANGELOG` / `engines`，见 §12.7。
> **包名归入 A2UI scope**（2026-12-11）：`@ui-sdk-a2ui/core` / `@ui-sdk-a2ui/vue`；`@ui-sdk-agent/*` 只留 driver。
> 未完成：版本号确认（`0.1.0-beta.1` 是否首发）与真正发 registry。
>
> 包落在 `packages/a2ui-core/`（协议层）与 `packages/a2ui-vue/`（Vue 适配），用法见包内 `README.md`。
>
> 基线：A2UI 协议 **1.0** · `@ui-sdk/vue` 0.1.0-beta.25 · Vue 3.5 · pnpm workspace（`packages/*`）

---

## 1. 定位

**把 agent 生成的 A2UI JSON，渲染成 `@ui-sdk/vue` 的部件。**

一句话边界：**只做渲染，不做生成、不做组件、不做传输。**

| 不做什么 | 交给谁 |
| --- | --- |
| 让模型产出 UI JSON、Express DSL、catalog 进 prompt | 官方 `@a2ui/agent`（Python / TS / Dart） |
| 按钮、输入框、对话框本身 | `@ui-sdk/vue` |
| SSE / WebSocket / AG-UI / A2A 传输、鉴权、服务进程 | 宿主后端（与 `@ui-sdk-agent/driver` 同一哲学：包不提供服务） |
| 视觉主题 | 宿主（v1.0 已移除 `theme`，样式完全归渲染方） |

### 与本仓库现有包的关系

| 包 | 职责 |
| --- | --- |
| `@ui-sdk/core` | 行为层 + `createAgent`（snapshot / act / query） |
| `@ui-sdk/vue` | Vue 部件（headless、`data-*` 状态、受控值） |
| `@ui-sdk-agent/driver` | **操作**已有页面：策略、确认、任务作用域、MCP |
| **`@ui-sdk-a2ui/vue`** | **生成**界面：A2UI 消息 → ui-sdk 部件 |

三者的关键协同，也是这个包存在的核心理由：

> A2UI 渲染出来的每一个控件都是 ui-sdk 部件，因此它会自动出现在 `createAgent().snapshot()` 里。
> **同一个界面，既能被 agent 生成，也能被 agent 操作。** 这是 React/Flutter 官方渲染器做不到的（它们渲染的是框架自有组件，agent 桥看不见）。

---

## 2. 功能范围

### 2.1 v0.1（MVP）必须完成

| # | 能力 | 说明 | 验收方式 |
| --- | --- | --- | --- |
| 1 | surface 生命周期 | 消费 `createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`；`deleteSurface` 后 DOM 与内部状态一起清理 | 一条消息流 → 断言节点数；删除后 `queryByRole` 为 null |
| 2 | 18 个 basic 组件 | 分三批（见 §6）；每个组件一个 `A2ui*.vue` | 每个组件一条渲染测试 |
| 3 | `Dynamic*` 三态绑定 | 字面量 / `{"@path": …}` / `{"@call": …}` 统一求值 | 三种形态各一条用例 |
| 4 | `ChildList` | 静态 id 数组 + 模板 `{path, componentId}`，支持相对 `basePath` 与 `@index` | 列表渲染 N 项、索引正确 |
| 5 | `Action` 派发 | `event` → 宿主回调；`functionCall` → 本地函数或 agent RPC | 断言 payload 的 `name` / `context` / `sourceComponentId` |
| 6 | `@checks` 校验 | 求值成 `{valid, message}`，接到 ui-sdk `Field` 的 `invalid` + `FieldError` | 违反 `length` 时错误文案出现、`cancel()` 阻止回写 |
| 7 | `@accessibility` | `label` / `description` / `live` / `hidden` → `aria-*` | 快照断言可访问名 |
| 8 | 自定义 catalog 注册 | `defineA2uiComponent()` + 运行时注册，支持多 catalog 共存 | 注册一个 `Select` 并渲染 |
| 9 | 导出 catalog | 同时导出 `catalog.json` 文件与代码常量，供 agent 侧直接加载 | parity 测试（§8） |
| 10 | 无样式 | 不注入任何 CSS；宿主用 Tailwind / `web.css` 自己定 | 包内无 `.css` 文件 |
| 11 | **框架无关的核心层** | `packages/a2ui-core` 不 import `vue`，全部用普通 TS；变更通过订阅回调发出 | 源码扫描测试（§8） |
| 12 | **双向 RPC** | `callAgentFunction` / `agentFunctionResponse` / `callRendererFunction` / `error` 回传；出站统一走 `onOutbound` + `toWireMessage()` | agent 函数路由、无传输快速失败、超时、`processAsync` 回执（§12.6） |

### 2.2 v0.1 明确不做

| 项目 | 原因 | 何时考虑 |
| --- | --- | --- |
| v0.9 / v0.9.1 兼容 | 1.0 是 `@` 前缀的破坏性变更，双版本会污染所有解析路径 | 不做（2026-12-16 决定，见 `docs/a2ui-beta3-plan.md` §3） |
| agent 侧生成器 / Express DSL | 官方 SDK 已覆盖，且需要 Python/TS 服务端 | 永不（不属于本包） |
| Markdown 渲染（`Text`） | 引入 `markdown-it` 会强制所有用户承担体积；A2UI 只要求"尽力渲染" | 由宿主通过 `renderText` 钩子提供 |
| 图标库（`Icon`） | 不绑定 lucide；basic catalog 的 `Icon` 本身支持 `svgPath` | 内置 64 个枚举的 path（见 §3） |
| 主题 / `surfaceProperties` | 1.0 已移除，视觉归宿主 | 永不 |
| 服务端渲染 A2UI | 消息流是运行时的；SSR 只渲染空 surface 外壳 | 不需要 |
| 媒体兜底（`Image` / `Video` 的加载中与失败态） | 原生元素的默认行为已能用；`A2uiContext` 是导出类型，钩子形状未定 | 已在 `0.1.0-beta.2` 以宿主钩子 `renderMediaFallback` 提供（见 §2.3） |
| Devtools / 消息回放 | 属调试工具，不是库能力 | v0.4 视需求 |

### 2.3 v0.2+ 候选

- Nuxt 模块（对齐 `@ui-sdk/vue/nuxt` 的自动导入体验）
- 与 driver 的可选集成：`action` 上挂 `policy` / `confirm`
- `getRendererCapabilities({ includeInlineCatalogs: true })` 会把 **basic catalog 的 ~40KB** 一起内联。
  合规 agent 本来就自带这份，重发只烧 token（`@a2ui/agent` 的 `resolveCatalogs` 收到后还会 warning +
  丢掉重复的那份）。`apps/agent-playground` 现在是在宿主侧自己剥掉再发（`rendererCapabilities()`），
  说明这道口该由包来收：`includeInlineCatalogs` 只带**非内置**的 catalog，或另给一个
  `includeCatalogs: [...]` 白名单。
- `revealOf` 的宿主开关：beta.3 的口径是「用户写过、或 agent 预填了内容才显示校验」（`touched` +
  `hasFieldContent`），提交级校验交给 agent。业务若需要「点提交后把所有字段一次性标红」，协议里没有
  touched / dirty 字段可以表达，只能二选一：agent 收到 action 后自己回写提示（现在的能力就够），或
  渲染器给宿主一个选项（例如 `createA2ui({ revealValidation: "touched" | "always" })`）。
  倾向后者作为 beta.4 候选，但先要确认它不会变成「渲染器替业务判提交」的滑梯 —— `always` 只影响展示，
  不产生校验结果，也不拦截 action。
- ~~v0.9.1 兼容分支~~ → **不做**（2026-12-16 决定，理由见 `docs/a2ui-beta3-plan.md` §3）

#### 已在 `0.1.0-beta.2` 完成

- **能力协商**：`store.getRendererCapabilities({ includeInlineCatalogs })` / `getRendererDataModel()`，
  以及运行时 `addCatalog()` 与 `Catalog.derive`。协议里没有独立的"tell me your capabilities"消息，
  握手由宿主走自己的传输。
- **`renderMediaFallback`**：宿主决定「图没加载出来时显示什么」的钩子，与 `renderText` 同族，
  放 `A2uiContext` / `createA2ui` 的 options 上（宿主级、一次配置全站生效）。最终签名：
  ```ts
  renderText?: (text: string) => TRender
  renderMediaFallback?: (state: {
    status: "loading" | "error"
    variant: string
    description?: string
    node: ComponentNode
  }) => TRender
  ```
  `TRender` 按框架实例化：Vue `VNodeChild`、React `ReactNode`、Solid `JSX.Element`、
  Angular `TemplateRef`（`$implicit` 传值）、Web Components `Node | string`；Svelte 写成带参数的
  snippet（`Snippet<[string]>` / `Snippet<[A2uiMediaFallbackState]>`），不进 `A2uiHostHooks<TRender>` 泛型。
  - **不是协议欠账**：`Image` 只有 `url` / `description` / `fit` / `variant`，没有兜底字段。加 per-node
    字段会破坏 basic 18 的 parity，所以只能走宿主钩子；agent 看不到它，因此不算协议扩展。
  - 定下来的几件事：① 覆盖 `Image` / `Video` / `AudioPlayer` 三个媒体组件；② 全 variant 生效，
    外观由宿主自己的占位组件决定；③ 原生元素保留在 DOM 里（只 `hidden`），否则收不到
    `load` / `loadedmetadata` / `error`；④ 没有走 `Avatar` + `AvatarFallback` —— 那会锁死一种外观，
    也会丢掉原生 `<img>` 的渐进显示；⑤ SSR 首帧就是 loading 态，水合后缓存命中会切回原生元素。
  - 渲染器绝不拿 `description` 首字母猜 initials，也不内置 Markdown。

---

## 3. 依赖说明

### 运行时依赖

| 类型 | 包 | 版本 | 理由 |
| --- | --- | --- | --- |
| **dependency** | `@a2ui/web_core` | `^0.18.0` | 协议解析、schema 校验、dataModel、函数求值、消息处理。**注意包版本 0.18 ≠ 协议版本 1.0** |
| peer | `@ui-sdk/vue` | `^0.1.0-beta.25` | 全部 UI 部件 |
| peer | `@ui-sdk/core` | `^0.1.0-beta.25` | `@ui-sdk/vue` 的 peer，宿主需同装 |
| peer | `vue` | `>=3.5` | 与 `@ui-sdk/vue` 保持一致 |

`@a2ui/web_core` 是唯一硬依赖。`0.1.0-beta.3` 起钉 `^0.18.0`（0.18 修了 `numeric` / `formatNumber` /
`formatCurrency` 对数字字符串的处理，并新增 Lit-free 的 `./universal/host` 入口），
导出 `./v1_0`、`./catalog`、`./processing`、`./resolution`、`./reactivity`、`./rpc` 等子入口。

### 传递依赖与体积（需要在 README 里写明）

`@a2ui/web_core@0.18.0` 自带：`lit`、`zod`、`@lit/context`、`validate-color`、`zod-to-json-schema`、`@preact/signals-core`。

影响：即使用户只要 Vue 渲染器，也会把 Lit 拉进依赖树。缓解办法：

1. 只 import 用得到的子入口（`@a2ui/web_core/v1_0`、`/catalog`、`/processing`），不 import 根入口
2. `sideEffects: false`，让宿主 bundler 能摇掉未用部分
3. 在 v0.3 评估"自研最小解析层"（约 600 行：JSON Pointer、Dynamic* 求值、schema 校验用 Ajv）——**如果 Lit 依赖在真实项目里造成明显体积问题再启动**

### 不引入的依赖（有意为之）

| 需求 | 替代方案 |
| --- | --- |
| Markdown（`Text`） | 默认输出纯文本 + `renderText` 钩子，宿主自己接 `markdown-it` |
| 图标（`Icon` 64 个枚举） | 内置枚举 → SVG path 映射表（约 8 KB），零依赖；也支持 `svgPath` 直传 |
| 日期格式化（`formatDate`） | 用 `Intl.DateTimeFormat` + TR35 pattern 的轻量转换（约 60 行） |
| 深度响应式 | Vue 自带 `shallowRef` / `computed`，不需要额外状态库 |

### 开发依赖

`@a2ui/agent`（用真实 generator 产出测试消息，避免手写 JSON 漂移）、`@testing-library/vue`、`jsdom`、`vitest`、`typescript`、`@vitejs/plugin-vue`、`vue-tsc`。

---

## 4. 对外 API 草案

以下名称**暂定**，确认后固化为公开 API。

```ts
// 应用入口
import { createA2ui } from "@ui-sdk-a2ui/vue"

const a2ui = createA2ui({
  catalog: uiSdkCatalog,          // 默认 catalog，可传多个
  functions: uiSdkFunctions,      // 本地函数实现（formatCurrency 等）
  onAction: (action) => sendToAgent(action),
})

app.use(a2ui)
```

```vue
<!-- 渲染一个 surface；一个页面可以有多个 -->
<A2uiSurface surface-id="main" @action="sendToAgent" />
```

```ts
// 自定义组件（如 Select、Toast）
import { defineA2uiComponent } from "@ui-sdk-a2ui/vue"

export const A2uiSelect = defineA2uiComponent({
  name: "Select",
  schema: SelectSchema,           // zod 或 JSON Schema，二者都接受
  component: SelectImpl,          // Vue 组件，props 已解析成字面量
  allowedParents: ["Column", "List"],
})
```

```ts
// catalog 双出口：给渲染器用，也给 agent 侧用
import {
  uiSdkCatalog,        // 代码侧 Catalog 实例
  uiSdkCatalogJson,    // 可直接写盘的 JSON
} from "@ui-sdk-a2ui/vue/catalog"
// 需要文件时用子路径导出：
import catalog from "@ui-sdk-a2ui/core/catalog.json" with { type: "json" }
```

设计约束：

- **渲染器不掺业务**。`A2uiSurface` 只发 `action`，不 fetch、不存业务状态。
- **单一真相源**。所有可编辑值都从 dataModel 读、经 `set(path, value)` 写回，组件不留本地副本。
- **可脱离 app 使用**。`createA2ui` 也返回 `{ processor, mount }`，供非 Vue app（如微前端）手动接。

---

## 5. 目录结构

两包发布：`packages/a2ui-core` 不依赖任何 UI 框架，`packages/a2ui-vue` 只做 Vue 适配。React / Svelte 适配器直接依赖同一个 core，不再复制协议实现。

```
packages/a2ui-core/            # 框架无关；Vue / React / Svelte 共用
  package.json
  tsconfig.json
  vitest.config.ts
  scripts/build-catalog.mjs    # 生成 ui-sdk.v1.json
  src/
    index.ts                   # 公共 API：surface store、registry、binding、adapter 原语
    adapter.ts                 # 隔离 @a2ui/web_core 的 API（升级只改这里）
    surface.ts                 # MessageProcessor 生命周期、多 surface、订阅式变更通知
    binding.ts                 # @path / @call 求值，相对 basePath
    children.ts                # ChildList 解析、循环引用与深度保护
    validation.ts              # @checks 结果归一（求值在 web_core binder）
    functions.ts               # 14 个 basic 函数的暴露与内省
    registry.ts                # 组件名 → 实现（值为 unknown，不写框架类型）
    types.ts                   # 数据/消息/规格类型，不含 Ref、SFC 等框架类型
    errors.ts
    media.ts                   # 媒体 URL scheme 白名单
    icons.ts                   # 59 个枚举 → svgPath（实测 schema 是 59 个）
    catalog/
      ui-sdk.v1.json           #   发布给 agent 侧（必须出现在 files 里）
      catalog.ts               #   代码侧定义，与 JSON 做 parity 测试
packages/a2ui-vue/             # 只做 Vue 适配
  package.json
  src/
    index.ts                   # createA2ui / A2uiSurface / 组件导出
    catalog.ts                 # 转发到 @ui-sdk-a2ui/core/catalog
    context.ts                 # provide / inject（A2uiContext）
    reactive.ts                # useA2uiNode / useSurfaceRoot（shallowRef + 一次 effect）
    inputs.ts                  # 受控回写、属性形态收敛（writeBack / asText / isoBound）
    layout.ts                  # Row/Column/List 的内联 flex
    install.ts                 # createA2ui / A2uiRenderer
    components/                # 平铺；一个 A2UI 组件一个 .vue
      A2uiText.vue A2uiImage.vue A2uiIcon.vue A2uiVideo.vue A2uiAudioPlayer.vue
      A2uiRow.vue A2uiColumn.vue A2uiList.vue A2uiCard.vue A2uiDivider.vue
      A2uiButton.vue A2uiTextField.vue A2uiCheckBox.vue
      A2uiChoicePicker.vue A2uiSlider.vue A2uiDateTimeInput.vue
      A2uiTabs.vue A2uiModal.vue              #   容器（M3）
      index.ts                                #   builtinComponents 注册表
    ComponentHost.vue          # 递归渲染 + 错误边界
  docs/
    llms.txt                   # 面向 agent 的入口表
```

组件规格没有单独做成 `specs/*.ts`：`catalog.json` 已经是权威 schema，props 级映射写在
包内 README 的「实现范围」表里。等第二端（`a2ui-react`）落地、三端要共享同一份映射语义时，
再把这张表抽成 `core/specs/*` 才有意义——现在抽等于给唯一消费者加一层间接。

硬约束：**`packages/a2ui-core/src/**` 里不允许出现 `from "vue"` 或 `.vue` 引用**。core 包自己的测试扫源码兜底（见 §8），比约定可靠。

对齐 `@ui-sdk/vue` 的形态：两个包的 `main` / `types` / `exports` 都指向 `dist`（ESM 产物 + 类型声明），
源码不随包发布。**不使用** `agent-driver` 的源码分发——它会强迫宿主编译 `.ts` / `.vue`，
并把 `web_core` 的 CJS 依赖漏进宿主 dev server（§12.4 是踩坑记录）。

---

## 6. 实现要点（关键技术决策）

| 决策 | 选择 | 理由 |
| --- | --- | --- |
| 渲染粒度 | 每个 catalog 组件一个 `.vue`，`ComponentHost` 递归 | 单组件可独立测试、可单独替换 |
| 响应式 | `shallowRef` 持有 surface 状态 + `computed` 求绑定值 | 组件树可能上千节点，`reactive` 深代理开销大 |
| 组件本地状态 | 只允许 `Tabs` 选中项与 `Modal` 打开态 | 协议里没有这两个字段（已知缺口），只能作为渲染器本地视图状态；不写回 dataModel，`updateComponents` 后按当前数据重新裁决 |
| 递归保护 | 循环引用检测 + 最大深度（默认 32） | 模型可能产出 `a → b → a` |
| 错误隔离 | 单个组件渲染失败只渲染占位，兄弟继续 | 对应规范的 failure propagation |
| 校验语义 | 不翻译成 `required`/`pattern`，统一 JS 求值后传 `invalid` | A2UI 的 `regex` 是受限方言，与浏览器语义不同 |
| 媒体 URL | 渲染前按规范做 scheme 白名单校验 | 不依赖浏览器兜底 `javascript:` |
| 受控写回 | `@value-change` → `set(path)`；检查 `details.cancel()` | 与 `NewUserDialog` 里 TanStack Form 的接法一致 |
| 框架能力注入 | `core` 通过 `RendererAdapter`（`createState` / `onCleanup`）取响应式原语 | 三端适配层只实现这一个接口，core 不认识任何框架 |
| agent bridge 覆盖 | 只让真正落在 ui-sdk 原语上的组件进 `snapshot()`；纯展示组件不硬塞 | bridge 按原语实例注册，不扫 DOM；为进快照而给 `span` 套一层原语只会污染 `component` 语义。边界由 `src/agent.test.ts` 锁定 |
| 组件规格 | 每个 A2UI 组件一份 `spec`（props 名、Dynamic 类型、必填、对应 ui-sdk 部件） | 三端共享映射语义，`catalog.json` 由 spec 生成，避免三份 schema 漂移 |

### 组件批次

| 批次 | 组件 | 依赖的 ui-sdk 部件 |
| --- | --- | --- |
| A（先做，无交互） | Text, Image, Icon, Video, AudioPlayer, Row, Column, List, Card, Divider | 原生元素 + `Separator` |
| B（表单） | Button, TextField, CheckBox, ChoicePicker, Slider, DateTimeInput | `Button`、`Field`、`Input`、`Textarea`、`NumberInput`、`PasswordInput`、`Checkbox`、`RadioGroup`、`Combobox`、`Slider`、`DatePicker`、`DateInput`、`TimeInput` |
| C（容器） | Tabs, Modal | `Tabs*`、`Dialog*` |

---

## 7. 里程碑

| 里程碑 | 内容 | 状态 |
| --- | --- | --- |
| **M0 骨架** | 包脚手架、`core-adapter`、surface 生命周期、`ComponentHost`、批次 A 的 3 个组件（Text / Column / Button）；另含 Row / List / Card / Image / Divider | ✅ 2026-12-09 |
| **M1 内容与布局** | 批次 A 完成（10 个）、绑定求值、相对路径 | ✅ 2026-12-09，补 `Icon`（59 枚举内置表）/ `Video` / `AudioPlayer` |
| **M2 表单闭环** | 批次 B（6 个）、`@checks`、`functions.ts`（14 个） | ✅ 2026-12-09，`TextField` / `CheckBox` / `ChoicePicker` / `Slider` / `DateTimeInput` 全部落地 |
| **M3 容器与扩展** | 批次 C、`defineA2uiComponent`、多 catalog、`@accessibility` | ✅ 2026-12-09，`Tabs` 默认选中第一项、`Modal` 由 trigger 打开，两者都是本地视图状态；注册表与 catalog 加 parity 断言 |
| **M4 文档与发布** | `catalog.json`、`llms.txt`、README 双语、消费者验证、`0.1.0-beta.1` | 文档、消费者验证、`dist` 构建与发布元数据已完成（§12）；剩版本号确认与发布 |

原估 9–14 人日，不含视觉打磨（本包不产样式）。M0–M2 实际在一天内完成，因为协议解析复用了 `@a2ui/web_core`，工作量集中在「属性 → 部件」这一层薄映射。

---

## 8. 测试策略

| 类型 | 覆盖 | 工具 |
| --- | --- | --- |
| 单元 | JSON Pointer 解析、相对路径、`@index`、14 个函数 | vitest |
| 组件 | 18 个组件各一条"最小消息 → 期望 DOM" | `@testing-library/vue` + jsdom |
| 契约 | `ui-sdk.v1.json` ↔ `catalog.ts` 的组件名、props、必填项一致 | 参考 A2UI 官方的 catalog parity 测试 |
| 集成 | 用 `@a2ui/agent` 真实生成一条消息流 → 渲染 → 断言 | `@a2ui/agent`（devDependency） |
| 协同 | 渲染后 `createAgent().snapshot()` 能列出全部控件，且都有 label | `@ui-sdk/vue/agent` |
| 边界 | `packages/a2ui-core/src/**` 不含 `from "vue"` / `.vue` 引用；`specs` 与 `catalog.json` 同名同 required | 源码扫描 + parity 测试 |

协同测试是这个包最有价值的回归项：它同时验证"生成"和"可操作"两条链路没断。

---

## 9. 仓库接入

1. 目录落 `packages/a2ui-core/` 与 `packages/a2ui-vue/`，pnpm workspace 的 `packages/*` 自动纳入；工程内依赖一律 `workspace:*`，由 `pnpm check:deps` 强制（见 §12.5）。
2. `package.json` 要点（照 `agent-driver` 的写法）：

```json
{
  "name": "@ui-sdk-a2ui/vue",
  "version": "0.1.0-beta.2",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "files": ["src/**/*.ts", "src/**/*.vue", "src/**/*.json", "!src/**/*.test.ts", "docs", "README.md", "README.en.md"],
  "sideEffects": false,
  "peerDependencies": {
    "@ui-sdk/core": ">=0.1.0-beta.25 <0.2",
    "@ui-sdk/vue": ">=0.1.0-beta.25 <0.2",
    "vue": ">=3.5"
  },
  "dependencies": { "@a2ui/web_core": "^0.18.0" },
  "publishConfig": { "access": "public", "registry": "https://registry.npmjs.org/" }
}
```

3. 三个容易漏的点：
   - `catalog/ui-sdk.v1.json` **必须**进 `files`，否则 agent 侧拿不到 schema，包等于废掉一半
   - `.vue` 也要进 `files`（`src/**/*.ts` 匹配不到）
   - `sideEffects: false`，否则 Lit 那部分摇不掉

---

## 10. 待确认的决策

| # | 问题 | 我的建议 |
| --- | --- | --- |
| 1 | 是否一开始就兼容 v0.9.1？ | **不**。1.0 的 `@` 前缀贯穿所有路径，双版本会让 `binding.ts` 复杂度翻倍。等真有 Gemini Enterprise 需求再加 |
| 2 | `Icon` 用内置 SVG 还是依赖 lucide？ | **内置**。64 个 path 约 8 KB，避免给所有用户加一个图标库 |
| 3 | `Text` 要不要内置 Markdown？ | **不内置**，给 `renderText` 钩子。Markdown 是渲染策略，不是协议能力 |
| 4 | 要不要一并提供 Nuxt 模块？ | **v0.2**。先保证纯 Vue 可用 |
| 5 | 是否在 `action` 上接 driver 的 `policy`/`confirm`？ | **v0.2 做成可选适配器**，不要在 v0.1 把两个包耦死 |

---

## 11. 多框架演进：`a2ui-react` / `a2ui-svelte` 怎么接

> 状态（2026-12-15）：六个适配包全部落地，统一 `0.1.0-beta.2`，协议层共用 `@ui-sdk-a2ui/core`。
>
> | 包 | 包内测试 | demo 消费者测试 | 产物形态 |
> | --- | --- | --- | --- |
> | `a2ui-core` | 23 | — | esbuild 打包 ESM + `tsc` 声明 |
> | `a2ui-vue` | 34 | 7 | esbuild 打包 ESM + `vue-tsc` 声明 |
> | `a2ui-react` | 23 | 7 | esbuild 打包 ESM + `tsc` 声明 |
> | `a2ui-svelte` | 28 | 9 | `svelte-package`：转发 `.svelte` + JS/d.ts，宿主插件编译 |
> | `a2ui-solid` | 29 | 6 | vite lib 打包 ESM + `tsc` 声明（Solid 2 / `@solidjs/web` client 条件） |
> | `a2ui-angular` | 29 | 7 | `ngc` AOT 全量编译 + 扩展名修正（上游 `@ui-sdk/angular` 是 partial 声明，需 Linker） |
> | `a2ui-web` | 63 | 7 | esbuild 单文件 ESM + `tsc` 声明；入口副作用注册 `<ui-*>` 自定义元素，不支持 SSR |
>
> **值转换 / 布局 / Tabs 展开已统一到 core**：`inputs.ts` / `layout.ts` / `tabs.ts` 只有一份实现，
> 适配器最多留一层薄转接（Vue / React / Svelte 的 `layout.ts` 把 core 的 kebab-case 转成 camelCase，
> Web 的 `inputs.ts` 把属性名映射到自定义元素）。
>
> 上游版本统一钉 `@ui-sdk/*` **0.1.0-beta.25**（`0.1.0-beta.2` 这一轮一起升的，beta.25 改过 `--ui-ring`，
> 所以六个 demo 的聚焦描边与弹窗观感跟着变了）。版本一致性由 `pnpm check:deps` 守：
> 所有 `packages/a2ui-*` 与 `apps/a2ui-*-demo` 的上游 `@ui-sdk/*` 必须同版本。

### 11.1 先看事实

| 包 | 版本 | peer |
| --- | --- | --- |
| `@ui-sdk/vue` | 0.1.0-beta.25 | `vue >=3.5`、`@ui-sdk/core` |
| `@ui-sdk/react` | 0.1.0-beta.25 | `react/react-dom >=19`、`@types/react`、`@ui-sdk/core` |
| `@ui-sdk/svelte` | 0.1.0-beta.25 | `svelte >=5.33`、`@ui-sdk/core` |
| `@ui-sdk/solid` | 0.1.0-beta.25 | `solid-js ^2`、`@solidjs/web ^2` |
| `@ui-sdk/web` | 0.1.0-beta.25 | 无框架运行时，`@ui-sdk/core` |

- 入口一一对应（Vue 多出来的只有 `.` 与 `./nuxt`）
- 实测 `@ui-sdk/react` 的 `dist/dialog.d.ts`：`Dialog`、`DialogTrigger`、`DialogBackdrop`、`DialogContent`、`DialogTitle`、`DialogDescription`、`DialogClose` —— **与 Vue 完全同名**
- `@ui-sdk/core` 本身就是 framework-free：键盘、焦点、ARIA 都在 core，框架包只负责把 slot 映射成元素

结论：

> **三端 renderer 的差异被压缩到"模板语法"，交互语义不是差异。**

所以「用哪些 ui-sdk 部件、props 怎么映射」可以共享，「写成 JSX 还是 SFC」不能共享。

### 11.2 可复用的边界

| 模块 | 复用度 | 说明 |
| --- | --- | --- |
| `core/adapter.ts` | **100%** | 隔离 `@a2ui/web_core` |
| `core/binding.ts` | **100%** | JSON Pointer + `@path` / `@call` |
| `core/children.ts` | **100%** | ChildList、循环与深度保护 |
| `core/validation.ts` | **100%** | `@checks` → `{valid, message}` |
| `core/functions.ts` | **100%** | 14 个内置函数（Intl） |
| `core/catalog/*` | **100%** | 协议产物，与渲染框架无关 |
| `core/specs/*` | **100%** | props 规格 |
| `core/types.ts`、`errors.ts` | ~95% | 组件值泛型化为 `unknown` |
| `core/surface.ts` | ~90% | 状态机全复用；变更通知抽成订阅接口 |
| `core/registry.ts` | ~80% | 结构复用，值是各框架组件 |
| `ComponentHost` | **0%** | 响应式 + 模板 |
| `components/A2ui*.vue` | **0%** | 模板必须三份 |
| `context.ts` | **0%** | 各框架机制不同 |

工作量集中在最后三行，但它们是薄的：一个 `A2uiTextField` 约 30–60 行，三端合计 2000 行量级，且不含业务逻辑。

### 11.3 目标形态

```
packages/a2ui-core/      # 已拆出（2026-12-10）
packages/a2ui-vue/       # ~700 行：context + reactive + 18 个 .vue + 入口
packages/a2ui-react/     # ~700 行：Context + hooks + 18 个 .tsx + 入口
packages/a2ui-svelte/    # ~700 行：context + runes + 18 个 .svelte + 入口
```

**不要做成单包多入口**（`a2ui/react`、`a2ui/svelte`）：peer 依赖会把三个框架一起拖进来，而 `@ui-sdk/react` 要求 React ≥19，装不上就只能整个放弃。

core 只依赖一个注入的原语接口：

```ts
// @ui-sdk-a2ui/core
export interface RendererAdapter {
  createState<T>(initial: T): StateHandle<T>   // Vue: shallowRef；React: useSyncExternalStore；Svelte: $state
  onCleanup(fn: () => void): void
}

export interface SurfaceHandle {
  props(node: A2uiNode, basePath?: string): Record<string, unknown>
  children(node: A2uiNode): ChildRef[]
  set(path: string, value: unknown): void
  dispatch(componentId: string, action: Action): void
}

export function createSurfaceController(options: {
  catalogs: Catalog[]
  adapter: RendererAdapter
  registry: Registry
  onAction(action: AgentAction): void
  onError(error: A2uiError): void
}): SurfaceController
```

三个适配层各自实现 `RendererAdapter`（约 20 行）和 18 个模板，其余全部来自 core。

### 11.4 组件规格：做 props，不做模板

```ts
export const textFieldSpec = {
  name: "TextField",
  parts: ["Field", "FieldLabel", "Input", "Textarea", "NumberInput", "PasswordInput"],
  props: {
    label: { dynamic: "string", required: true },
    value: { dynamic: "string", required: true, bind: true },
    placeholder: { dynamic: "string" },
    variant: { enum: ["shortText", "longText", "number", "obscured"], default: "shortText" },
  },
} as const
```

- `bind: true` 这一个标记就能让三端生成一致的受控回写代码 —— 这是最容易写歪的地方（Vue `@value-change`、React `onValueChange`、Svelte `onvaluechange` 名字不同，但"回写 dataModel + 检查 cancel"的语义相同）
- `catalog.json` 由这些 spec 生成，避免"schema 写一份、实现写三份"的漂移
- **不做模板 DSL**：三端语法差异太大，抽象下去就是自制框架，报错栈会完全失去可读性。18 个组件不值得

### 11.5 成本对比

| | 三份独立实现 | core + 三个薄层 |
| --- | --- | --- |
| 首版代码量 | 3 × ~1200 行 | 1200 + 3 × ~700 行 |
| 协议升级（如 1.0 → 1.1） | 改 3 处，漏一处就行为不一致 | 改 1 处 |
| 协议测试 | 跑 3 次 | 跑 1 次 + 3 份组件测试 |
| 新增一个 A2UI 组件 | 写 3 遍映射逻辑 | 1 份 spec + 3 份模板 |
| 调试成本 | 低（无间接层） | 略高（多一层） |

决定性的不是代码量，是**协议升级改一处**。A2UI 一年一个大版本（0.9 → 1.0 是破坏性的），三份独立实现迟早分叉。

### 11.6 现在就要守的 5 条（成本几乎为零）

1. `packages/a2ui-core/src/**` 不 import `vue`，一条源码扫描测试兜底
2. 不用 Vue 类型描述数据（不写 `Ref<T>`）
3. surface 的变更用 `onChange(listener)` 订阅，不把 `ref` 塞进 core
4. 框架能力走注入的 `RendererAdapter`，不直接 `ref` / `onMounted`
5. 每个组件配 `spec`，`catalog.json` 从 spec 生成

### 11.7 不该抽的

- **transport**（SSE / AG-UI / A2A 绑定）：每个宿主不同，放 examples
- **agent 侧**：官方 `@a2ui/agent`
- **样式**：`@ui-sdk/core/web.css` 已经跨框架通用，renderer 一行 CSS 都不该有
- **SSR 外壳**：Nuxt / Next / SvelteKit 各写各的，不要做"通用 SSR"

### 11.8 拆包决策（已执行）

**2026-12-10 已拆**：`packages/a2ui-core` 独立发布，`packages/a2ui-vue` 只保留 Vue 适配层。
触发条件是“第一个版本发布后立刻做 react / svelte”，此时拆包成本最低——再晚就是 breaking change。

拆分时的两个取舍：

- 保留 `@ui-sdk-a2ui/vue/catalog` 作为转发入口，消费者不必立即改 import；`./catalog.json` 子路径移除，改用 `@ui-sdk-a2ui/core/catalog.json`。
- 两个包发布 `dist`（ESM + `.d.ts`），与 `@ui-sdk/vue` 一致；源码不随包发布。

> 待核对：Svelte 包我只核对了 exports 数量与命名，未逐项验证部件导出名；实现前用同一脚本过一遍（React 已实测同名）。

### 11.9 scope 归属

A2UI 系列单列 `@ui-sdk-a2ui`，`@ui-sdk-agent/*` 只留 driver。判据是「谁安装它、跟谁一起升版本」，
不是「谁写的」：

| scope | 回答的问题 | 包 |
| --- | --- | --- |
| `@ui-sdk-agent/*` | agent 怎么**操作**页面 | `driver`（policy / confirm / MCP / bridge） |
| `@ui-sdk-a2ui/*` | agent 怎么**描述**页面 | `core`、`vue`，以及计划中的 `react` / `svelte` / 生成侧 |

理由：A2UI 与 driver 的版本轴、消费者、发布节奏都不同——只想要渲染器的人不必引入 agent 运行时；
protocol 升版（1.0 / 0.9.1 分支）也不该拉着 driver 一起解释。代价是多一个 npm org（已注册）
和一套发布 token，可接受。反例是不拆：等 `a2ui-*` 长到 5–6 个包时，`@ui-sdk-agent` 里会有一堆前缀包。

注意 `@ui-sdk-a2ui` 与上游 `@ui-sdk`（vercel-labs/ui）形似，README 需写明「非上游官方包」。

---

## 12. 消费者验证

验证分两层，避免「同一条链既当开发环境又当验收环境」：

| 层 | 位置 | 依赖形态 | 验什么 |
| --- | --- | --- | --- |
| 日常开发 | `apps/a2ui-vue-demo` | `workspace:*` 软链 | 渲染行为、18 个组件、RPC、agent bridge（7 条冒烟） |
| 发版验收 | `scripts/check-consumer.mjs` | 仓库外临时项目 + `file:` tarball | 装得进、`exports` 指向 `dist`、SSR 能跑、`.d.ts` 能被 `vue-tsc` 解析 |

### 12.1 为什么 demo 用 workspace、发版验收放进脚本

仓库内的依赖一律 `workspace:*`（`pnpm check:deps` 强制）：本地改 `packages/` 下的源码必须立刻生效，
否则会出现「代码改了页面没变」这种最难查的问题。

但软链会把**发布形态**的问题藏起来——入口是否指向 `dist`、`.d.ts` 能否被 `vue-tsc` 解析、
`@ui-sdk/core` 是否会解析出两份。这些只有真的装一个 tarball 才暴露得出来。
所以 demo 负责行为回归，`check:consumer` 在系统临时目录里（不继承 workspace、没有任何
`overrides`）用 `pnpm pack` 的产物装一个干净项目，等价于一个外部使用者。

demo 走的是包的公开入口 `dist`，所以命令前会自动构建（`predev` / `prebuild` / `pretypecheck` / `pretest`）：

```bash
pnpm build:a2ui vue          # 只建 core + vue（demo 的 pre* 都走这个形态）
pnpm build:a2ui              # 七个包全建：根 typecheck 与发版前用
pnpm dev:a2ui-vue-demo       # 起 demo（predev 自动建 core + vue）
pnpm build:a2ui-vue-demo     # vue-tsc -b && vite build
pnpm test:a2ui-vue-demo      # 消费者冒烟测试
```

`scripts/build-a2ui.mjs` 的位置参数是适配器名，`core` 始终自动带上；六个 demo 的 `pre*`
都按 `pnpm -w build:a2ui <自己>` 调用。**不要**在 demo 里按 `@ui-sdk-a2ui/*` 通配全量建：
每个包的 `prebuild` 都会先清空 `dist`，启动一个 demo 会把其他包（甚至正在跑的其他 demo）
的产物一起删了重建。

### 12.2 实测结果（Vite 8.4.1 / Vue 3.5.47 / pnpm 10.28.2）

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| `vite` dev | ✅ | 不需要任何 `optimizeDeps` 配置；渲染器作为 node_modules 依赖被预打包 |
| `vite build` | ✅ | 930 KB JS / 95 KB CSS（含 ui-sdk + web_core + catalog）；`catalog.json` 作为独立 asset 输出 |
| `vue-tsc -b` | ✅ | 顺着 `types` 读 `dist/*.d.ts` 与 `dist/**/*.vue.d.ts` |
| `vitest run` | ✅ 7/7 | 见 §12.3 |

`validate-color` 与「两份 `@ui-sdk/core`」都随 `dist` 消失：渲染器进 `node_modules` 后由 Vite
统一预打包，`web_core` 被内联进 dep chunk（`__toESM` 互操作），ui-sdk 只解析出一份。
实测 dep chunk 里没有任何裸 `validate-color` / `@a2ui/web_core` 导入。

### 12.3 冒烟测试覆盖（`apps/a2ui-vue-demo/src/consumer.test.ts`）

1. 四块 surface 全部渲染、`onError` 为空；首屏可见 15 个组件（`Video` / `AudioPlayer` / `Modal` 在未激活的标签页里）
2. 切过「媒体」「分享」两个标签页后，18 个 catalog 组件全部出现过
3. 输入写回 dataModel（渲染器不留本地副本）
4. 提交按钮的 action `context` 是求值后的值（含数组绑定）
5. `functionCall` 走 agent：出站 `callAgentFunction`、`toWireMessage()` 的 wire 形态、回执后结果由 `updateDataModel` 落地
6. Modal 内容进 DOM，且带 `role="dialog"`
7. agent bridge：`snapshot()` 含 `input` / `checkbox` / `tabs`，`act` 改邮箱后写回 dataModel

顺手抓到的真实问题：demo 第一版 JSON 里有一个 dangling child（`heroSpacer`），strict 校验以
`INTEGRITY_ERROR` 拒绝了整条 `createSurface`。这不是渲染器缺陷——失败传播按规范工作；
它说明 agent 侧产出必须做引用完整性检查，否则一屏全空。

### 12.4 源码分发时期踩到的坑（已由 `dist` 解决）

记录这些是因为它们解释了「为什么必须出 `dist`」，不是要读者去修：

- `main` / `types` / `exports` 指向 `src/*.ts` 时，宿主 bundler 得编译 `.ts` + `.vue`，
  TS 用户还会把包源码纳入自己的 program
- `web_core` 的 CJS 依赖（`validate-color`）会被漏进宿主 dev server：Vite 下必须手工
  `optimizeDeps.include`，否则页面报 `does not provide an export named 'default'`
- 渲染器的 `.vue` 从 `/@fs` 直出、ui-sdk 走预打包，会出现**两份 `@ui-sdk/core`**，
  `snapshot()` 为空；消费方必须把 ui-sdk 包一起从预打包里排除
- `src/test-setup.ts` 会混进 `npm pack` 的文件清单（46 个文件）

`dist` 之后：文件清单 38 个（vue）/ 29 个（core），不再有 `src/`；demo 的 `optimizeDeps` 整块删除。

### 12.5 拆包后的依赖解析

`a2ui-vue` 的 tarball 里，`@ui-sdk-a2ui/core` 会被 `pnpm pack` 固化成精确版本（`0.1.0-beta.1`）。
两种场景下的后果不同：

- **仓库内**：依赖写 `workspace:*`，pnpm 直接软链到 `packages/a2ui-core`，不解析 registry。
  早前为了让 demo 的 `file:` tarball 能解析这个传递依赖，根 `package.json` 用过
  `pnpm.overrides: { "@ui-sdk-a2ui/core": "link:packages/a2ui-core" }`。demo 改用 workspace 后
  这段已删除——`check:deps` 现在会拒绝 `overrides` 里的 `link:`，因为它会静默盖掉声明的版本，
  让「验证真实版本」退化成验证本地源码。
- **仓库外**：`check:consumer` 把 core 和 vue 打进同一个临时项目、两个 tgz 一起装，
  所以 `a2ui-vue` 的传递依赖在本地就能解析，不需要 registry 上先有 core。

发布顺序仍然是 **core 必须先于 `a2ui-vue`**：外部消费者装 `a2ui-vue` 时，core 只能来自 registry。

### 12.6 双向 RPC：补掉的协议欠账

v0.1 只做了"消息进来 → 界面出来"。1.0 的另一半是函数可以跑在 agent 侧，这一半现在补齐：

| 方向 | 消息 | 落点 |
| --- | --- | --- |
| 渲染器 → agent | `action` | `onOutbound({ type: "action" })`，`onAction` 仍然收语义版本 |
| 渲染器 → agent | `callAgentFunction` | `onOutbound`，回执用 `process({ agentFunctionResponse })` 结掉 |
| 渲染器 → agent | `rendererFunctionResponse` | `onOutbound`，由 `processAsync()` 等它跑完 |
| 渲染器 → agent | `error` | `onOutbound`，同时仍走 `onError` 做本地诊断 |
| agent → 渲染器 | `callRendererFunction` | `process()`（后台）/ `processAsync()`（可 await、可传 `userActivated`） |

实现要点，都是踩过的坑：

1. **出站只有一条通道**。`MessageProcessor` 开了 `unifiedOutbound`，同时**不再注册 `actionHandler`**；
   action 从信封回来再派发。否则同一个 action 会被派发两次。
2. **错误不再走 `errorHandler`**，改为订阅 `processor.model.onError` 与每个 `surface.onError`。
   后者是唯一能拿到 `agent` 调用失败（超时 / 取消 / 传输抛错）的通道，`errorHandler` 只覆盖消息处理错误。
3. **agent 函数必须先在 catalog 里声明**。strict 校验认签名，未声明的
   `action.functionCall` 会让整条 `updateComponents` 以 `Unrecognized function` 被拒——
   所以 `createUiSdkCatalog()` 新增 `agentFunctions`（转 `AgentFunction`，本地无实现）。
4. **没有传输就别挂着**。没有 `onOutbound` 也没有订阅者时，`callAgentFunction` 立刻抛
   `NO_OUTBOUND`，而不是等 30 秒超时；`agentCallTimeoutMs` 可配。
5. **action 不返回业务值**。`GenericBinder.bindAction` 把 `resolveAction` 的结果丢掉，
   所以返程结果只能走 `updateDataModel`（协议本来就要求 agent 决定 UI）。测试断言的是
   "回执前一直挂起、回执后 settle"，而不是返回值。
6. **`callRendererFunction` 只认 `rendererOrAgent`**。basic catalog 的 14 个函数默认
   `rendererOnly`，agent 调会被拒；要在测试里跑通得先覆写 `allowedCallers`。

验证：core 新增 `src/rpc.test.ts` 6 条（agent 路由 / 无传输 / 超时 / `processAsync` 回执 /
action 双通道 + wire 形态）；demo 新增第 4 块 `rpc` surface 与「出站消息」面板，浏览器里
点「查询客户」能看到完整的 `callAgentFunction` 信封、按钮 pending、以及 mock agent 回写的结果。

仍未接：v0.9 / v0.9.1（能力协商与 inline catalogs 已在 `0.1.0-beta.2` 补上，见 §2.3）。

### 12.7 发布形态：`dist` + 元数据

| 项 | `a2ui-core` | `a2ui-vue` |
| --- | --- | --- |
| JS | esbuild 打包 ESM，两个入口（`index` / `catalog/catalog`），`splitting`，裸依赖 `external` | `vite build` lib 模式，两个入口（`index` / `catalog`），`vue` / `@ui-sdk/*` / `@a2ui/*` / core 全 external |
| 类型 | `tsc -p tsconfig.build.json`（`emitDeclarationOnly`） | `vue-tsc -p tsconfig.build.json --emitDeclarationOnly` |
| 入口 | `dist/index.js`、`dist/catalog/catalog.js`、`dist/catalog/ui-sdk.v1.json` | `dist/index.js`、`dist/catalog.js` |
| 文件数 | 29 | 38 |
| LLM 文档 | `docs/llms.txt`（适配器作者与 agent 侧） | `docs/llms.txt`（页面接入） |

几个必须知道的细节：

1. **core 的 JS 用 esbuild 而不是 tsc**。源码里的相对导入没写扩展名，tsc 原样输出后
   Node ESM 解析不了；esbuild 打包时抹平。声明文件仍由 tsc 出——TS 自己能解析无扩展名路径。
2. **`catalogFileUrl` 已删除**。入口块是 chunk 还是 entry 会随打包变化，`import.meta.url`
   的相对位置不可靠，bundler 还会重写它。需要文件时用 `@ui-sdk-a2ui/core/catalog.json`。
3. **`emptyOutDir: false`**：`vue-tsc` 先把 `.d.ts` 写进 `dist`，`vite build` 不能清目录。
4. **`prepack: pnpm build`**：`pnpm pack` 永远拿到刚构建的产物；demo 的 `pre*` 钩子和
   `check:consumer` 都会顺带触发它。
5. **测试跑源码**：`a2ui-vue` 的 vitest 用 alias 把 core 的两个入口指回 `src`，不依赖先构建；
   demo 的冒烟经 workspace 走 `dist`；发布形态再由 `check:consumer` 用 tarball 覆盖——三层各有分工。
6. **元数据补全**：`repository` / `homepage` / `bugs` / `engines` / 包内 `LICENSE` /
   CHANGELOG；`files` 只列 `dist` 与文档，`src/test-setup.ts` 不再进包。
7. **`workspace:*` 只在 pnpm 里被替换**。`pnpm pack` / `pnpm publish` 会把它改写成
   `0.1.0-beta.1`；用 `npm publish` 会原样发出去，装的时候直接解析失败。发布前三件事：
   - `pnpm check:deps`：工程内依赖必须全是 `workspace:`，且 `overrides` 不允许 `link:` 自家包
   - `pnpm check:publish`：真打两个 tarball，断言 name / `main` / `types`、依赖里没有
     `workspace:`、vue 对 core 的依赖等于 core 的实际版本、有 `dist` 且没有 `src/`
   - `pnpm check:consumer`：仓库外干净项目装 tarball，跑 SSR 渲染与 `vue-tsc --noEmit`

   `prepublishOnly` 不替代这些——它看不到**打包后**的清单，也看不到消费者视角。
   一条命令跑完：`pnpm check`。

   完整的发版步骤（预检、合 main 与 tag 命名、per-package 发布与验收、失败处理）见
   [`docs/release.md`](./release.md)。

### 12.8 按钮文字跟随前景色

`Button` 的 `primary` 是深底浅字，但 `Text` 组件本身不该决定颜色。此前 demo 靠
`[data-a2ui-component="Button"] [data-a2ui-component="Text"] { color: inherit }` 兜底，
属于每个宿主都要重复写的债。

现在渲染器自己保证：`A2uiButton` 把标签包进 `<span data-a2ui-part="label" style="display: contents; color: inherit">`。
`display: contents` 保证不新增 flex item、不改变布局；`color: inherit` 让文字/图标跟着按钮前景色走。
宿主只负责给**容器**定颜色（demo 里就是 `body`），不必再写按钮内部的选择器。

---

## 附：为什么值得单独成包

单看渲染层，它"只是"把 JSON 翻译成组件。真正稀缺的是组合：

- 别的 A2UI 渲染器产出的是框架自有组件 → agent 桥看不见
- 这个包产出的是 ui-sdk 部件 → `snapshot()` 直接可读、`data-agent-confirm` 直接生效
- 于是"agent 生成界面"和"agent 操作界面"共用同一套安全属性和同一条验收测试

这是仓库里 `driver` 已经建好的能力，A2UI 渲染层是它的自然延伸，而不是另起一套。
