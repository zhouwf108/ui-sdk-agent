# A2UI 1.0 → @ui-sdk/vue 映射方案

> 目标：让 agent 生成界面（A2UI 声明式 JSON），渲染成本项目已有的 ui-sdk 部件；并且渲染出来的界面同样能被 agent 操作（ui-sdk 自带 `createAgent`）。
>
> 基线：A2UI **1.0**（2026-11-11 稳定版，Apache 2.0）· `@ui-sdk/vue` 0.1.0-beta.20 · Vue 3.5 · Tailwind v4。

---

## 0. 先分清两条路线

这两件事经常被混为一谈，但成本和适用场景完全不同：

| | **A2UI** | **ui-sdk `createAgent`**（WebMCP） |
| --- | --- | --- |
| 方向 | agent **描述** UI → 宿主用原生组件渲染 | agent **操作**已渲染的 UI |
| 载荷 | 声明式 JSON：组件 id + props + `@path` / `@call` | `snapshot()` / `act({steps})` / `query()` + 三个 MCP tool |
| 本项目现状 | **无 Vue 官方渲染器**，需自建渲染层 | **已内置**：`@ui-sdk/vue/agent` |
| 接入成本 | 一个渲染层 + catalog + 双向同步 | 一次 `createAgent()` 调用 + 控件命名 |
| 典型场景 | "帮我做个预算表"、"生成一个投诉表单" | "把这个表单填了"、"把这一行的状态改成启用" |

**推荐顺序：先 createAgent，后 A2UI。** 前者几行代码就能覆盖高频需求，后者是真正的增量能力。

两者叠加时有协同点，这也是本方案的核心设计原则：

> A2UI 渲染出来的每一个控件都是 ui-sdk 部件，因此 `createAgent().snapshot()` 天然能看见并操作它们。
> 同时 A2UI 的 `@accessibility.label` 正好满足 agent bridge 的"每个控件必须有名字"检查项。

也就是说：**catalog schema 里把 `label` 设为必填，一次满足 A2UI 可访问性 + agent 可发现性两个要求。**

---

## 1. 架构选型

| 方案 | 做法 | 判断 |
| --- | --- | --- |
| **A（推荐）** | 依赖 `@a2ui/web_core`，只自写 Vue 绑定层 | 复用协议大半，成本可控 |
| B | 直接用社区 `a2ui-vue` / `@vkdevfolio/a2ui-vue` | 只支持 v0.9 语义，**不可用于 1.0** |
| C | 全自研协议解析 | 不建议，等于自己维护校验器 + 函数求值器 |

### 方案 A 的分工

`@a2ui/web_core` 已经提供：

- `Catalog` / `Catalog.fromJson()`、catalog 注册与多 catalog 混用（`@catalogId`）
- `MessageProcessor`：消费 `createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`
- JSON Schema 校验、`DynamicString` 等类型与 Zod schema（`@a2ui/web_core/v1_0`）
- data model 解析（`@path`）、函数求值（`@call`）、`@checks` 求值
- 函数路由：本地有实现就跑本地，没有就发 `callAgentFunction`；`allowedCallers` / `requiresUserActivation` 边界
- `supportedCatalogIds` 能力协商

本项目需要自己写（官方没有 Vue 适配）：

1. `registry`：A2UI 组件名 → Vue 组件
2. **响应式桥**：把 `MessageProcessor` 的变更通知接到 Vue 的 `shallowRef` / `computed`
3. `ChildList` 递归渲染（含模板 + 相对 `basePath`）
4. `Action` 派发到 `action` / `functionCall` 两条出口
5. 受控值回写 dataModel（ui-sdk 是受控组件，见 §5）

**成本预期**：骨架 400~600 行（不含组件实现）。真正的工作量在组件映射的细节，不在协议。

---

## 2. 四层映射总览

| 层 | A2UI 概念 | 本项目落点 |
| --- | --- | --- |
| L0 传输 | 传输无关，消息按顺序投递 | AG-UI / A2A / SSE（JSONL 分行） |
| L1 消息 | 见下表 | `MessageProcessor` + Vue 状态容器 |
| L2 catalog | 组件 schema + functions + `instructions` | `catalog.json` + `registry.ts` |
| L3 绑定 | `@path` / `@call` / `@checks` | `ref`/`reactive` + `computed` + `Field` 校验 |

### L1 消息清单

**agent → renderer**

| 消息 | 用途 | 本项目处理 |
| --- | --- | --- |
| `createSurface` | 建 surface，可内联组件树 + dataModel（1.0） | 新建 surface，一次渲染出完整界面 |
| `updateComponents` | 增量增删改组件（整条替换，含 `@metadata`） | 按 id patch，不重建整棵树 |
| `updateDataModel` | 改数据（`path` + `value`） | 写入 dataModel，触发绑定重算 |
| `deleteSurface` | 销毁 | 卸载子树 |

**renderer → agent**

| 消息 | 触发 |
| --- | --- |
| `action` | 用户点了带 `Action.event` 的控件；带 `name` / `surfaceId` / `sourceComponentId` / `timestamp` / `context` |
| `callAgentFunction` | 渲染器本地没有该函数实现时的隐式回退（含 `functionCallId`） |
| `rendererFunctionResponse` | 回应 agent 发来的 `callRendererFunction` |
| `error` | `VALIDATION_FAILED` / `EXPRESSION_ERROR` / `INTEGRITY_ERROR` |

`Action` 在 schema 里只有两种形态，映射时不要搞混：

```json
{ "event": { "name": "submit", "userMessage": "提交了表单", "context": { "id": { "@path": "/form/id" } } } }
{ "functionCall": { "@call": "openUrl", "args": { "url": "https://…" } } }
```

---

## 3. basic catalog 18 个组件 → ui-sdk 映射

官方 basic catalog 正好 18 个组件、14 个函数。这一层是映射的主体。

> **落地修订（2026-12-09）**：下表是最初的设计稿，实现时有五处改动，以 `packages/a2ui-vue` 为准。
> 1. 全部改为 **headless + `data-*`**，不用 Tailwind class（本包不发 CSS，宿主没装 Tailwind 时 class 会静默失效）
> 2. `Icon` 不引 `@lucide/vue`，改为内置 59 个枚举的 SVG `path` 表（schema 里就是 59 个，不是 64）
> 3. `ChoicePicker` 的 `filterable` 用本地过滤框，不再走 `Combobox`
> 4. `DateTimeInput` 统一用 `DateInput`（`granularity="minute"` 覆盖日期+时间）/ `TimeInput`，没有引入日历弹层
> 5. `Tabs` / `Modal` 的选中态与打开态改为 **受控 + 本地 `ref`**（`:value` / `:open` + 事件回写本地状态），
>    不用 `default-value` 这种非受控写法；`Modal` 不包 `DialogTrigger`，也不猜标题

| A2UI | 关键 props | ui-sdk 组合 | 映射规则 / 缺口 |
| --- | --- | --- | --- |
| `Text` | `text`, `variant`(caption/body), `weight` | 原生 `<span>` | `variant` → `data-variant`，排版归宿主；`text` 默认纯文本，Markdown 走 `renderText` 钩子 |
| `Image` | `url`, `description`, `fit`, `variant` | 原生 `<img>` | `fit` → `object-fit`；`variant` 决定尺寸档（icon 24px / avatar 圆角 / header 全宽 200px）；**`description` 必须落到 `alt`** |
| `Icon` | `name`（59 个枚举）或 `svgPath` | 内联 `<svg>` | 枚举 → 内置 `path` 表（`src/core/icons.ts`，描边 24×24）；`{ svgPath }` 直传按填充渲染；有 `@accessibility.label` 时 `role="img"`，否则 `aria-hidden` |
| `Video` | `url`, `posterUrl` | 原生 `<video controls>` | 全宽；`posterUrl` 先出海报帧 |
| `AudioPlayer` | `url`, `description` | 原生 `<audio controls>` | 全宽；`description` 作为可访问名 |
| `Row` | `children`, `justify`, `align`, `weight` | `<div class="flex">` | `justify` → `justify-{start\|center\|end\|space-between\|…}`；`align` → `items-*`；`weight` → `style="flex-grow"`
| `Column` | 同上（纵轴） | `<div class="flex flex-col">` | 同上，主轴换纵轴 |
| `List` | `children`, `direction`, `align` | 滚动容器 `<div class="overflow-auto">` | `direction="horizontal"` → `flex-row` 且子项限宽；`children` 可用模板 `{path, componentId}` → `v-for` + `@index` |
| `Card` | `child`（**只能一个**） | `<div class="rounded-lg border p-4">` | **ui-sdk 无 Card 部件**，用容器 div；`web.css` 默认直角，本项目已覆盖 `--ui-radius: 0.5rem` |
| `Tabs` | `tabs[]`: `{title, child}` | `Tabs` + `TabsList` + `TabsTab` + `TabsPanel` | `title` → `TabsTab` 文本，`child` → `TabsPanel`；**A2UI 没有 selected 索引**：受控 `:value` + 本地 `ref`，默认第一项（缺口见 §5.3） |
| `Modal` | `trigger`, `content` | `Dialog` + `DialogBackdrop` + `DialogContent` + `DialogClose` | `trigger` 包一层可点击容器（点子树任意位置即打开），`content` → `DialogContent`；`@accessibility.label` → `role="dialog"` 的可访问名，不从 content 里猜标题 |
| `Divider` | `axis` | `Separator` | `axis` → `orientation`（`vertical` 时父级需有高度） |
| `Button` | `child`(≤1 个), `variant`(default/primary/borderless), `action` | `Button` | `child` 渲染进默认插槽；`variant` → class / `data-variant`（`web.css` 支持 `solid`、`destructive`，其余自定义）；`action` → `@click`，**返回 Promise 即进入 pending**，正好对应远程函数调用 |
| `TextField` | `label`, `value`, `placeholder`, `variant`(longText/number/shortText/obscured) | `Field` + `FieldLabel` + `Input`（或 `Textarea` / `NumberInput` / `PasswordInput`） | `longText`→`Textarea`，`number`→`NumberInput`，`obscured`→`PasswordInput`；`value` 受控绑定 `@path` |
| `CheckBox` | `label`, `value`(DynamicBoolean) | `Field` + `Checkbox` + `CheckboxIndicator` | `value` → `:checked` 受控；勾选写回布尔值；勾的图形由 CSS 画（`CheckboxIndicator` 是空 `span`） |
| `ChoicePicker` | `label`, `options[]`, `value`(string[]), `variant`, `displayStyle`, `filterable` | `RadioGroup`+`Radio`（单选）/ `CheckboxGroup`+`Checkbox`（多选） | `mutuallyExclusive`→`RadioGroup`，写回单元素数组；`multipleSelection`→`CheckboxGroup`；`displayStyle="chips"` 只打 `data-a2ui-display-style`；`filterable`→本地过滤框（视图状态，不进 dataModel） |
| `Slider` | `label`, `min`, `max`, `value`, `steps` | `Slider` + `SliderControl` + `SliderTrack` + `SliderIndicator` + `SliderValue` | **`steps` 是离散份数，不是步长**：`step = (max - min) / (steps - 1)`；`value` 受控 |
| `DateTimeInput` | `value`, `enableDate`, `enableTime`, `min`, `max`, `label` | `DateInput` / `TimeInput` | `enableDate && enableTime`→`DateInput granularity="minute"`；仅 date→`DateInput granularity="day"`；仅 time→`TimeInput`；值统一按 ISO 8601 字符串进出 dataModel；`min` / `max` 形态不合法时直接丢弃，避免整段控件不可用 |

### 14 个函数

| 类别 | 函数 | 落点 |
| --- | --- | --- |
| 校验 | `required` `regex` `length` `numeric` `email` `and` `or` `not` | 求值成 `{valid, message}`，喂给 `Field` 的 `invalid` + `FieldError` |
| 格式化 | `formatString` `formatNumber` `formatCurrency` `formatDate` `pluralize` | 纯函数，建议直接用 `Intl` 实现一份 `functions.ts`（`formatDate` 接受 TR35 pattern，需要小转换层） |
| 副作用 | `openUrl` | `requiresUserActivation: true` —— 必须由真实点击触发 |
| 系统 | `@index` | 列表模板内，`v-for` 的索引（仅在集合作用域有效，根作用域调用应报错） |

---

## 4. 属性级规则

| A2UI 形态 | 判定 | Vue 侧 |
| --- | --- | --- |
| 字面量 | 直接是值 | `string` / `number` / `boolean` |
| 数据绑定 | `{"@path": "/form/name"}` | `computed(() => get(model, path))` |
| 函数调用 | `{"@call": "formatCurrency", "args": {...}}` | `computed(() => evalFn(...))`，异步时给 pending 态 |
| 子节点 | `["a","b"]` 或 `{path, componentId}` | `v-for` 渲染 `ComponentHost`，模板项带上相对 `basePath` |
| 校验 | `"@checks": [{condition, message}]` | `Field :invalid` + `FieldError` |
| 可访问性 | `"@accessibility": {label, description, live, hidden}` | `aria-label` / `aria-description` / `aria-live` / `aria-hidden` |
| 扩展元数据 | `"@metadata": {extensions: {…}}` | 落到 `data-*`（如埋点 id）或直接忽略 |

两条硬规则：

1. **v1.0 的 `@` 前缀是保留命名空间**，单个 `@` 开头且非已知指令的键必须被拒绝；字面量 `@` 开头的属性要写成 `@@`。
2. catalog 标识符必须满足 `^[\p{XID_Start}_][\p{XID_Continue}]*$`（UAX #31），且不能以 `@` 开头。

---

## 5. 状态同步（最容易翻车的部分）

### 5.1 受控 vs 非受控

ui-sdk 组件默认自管状态，传了值才受控。**A2UI 场景必须全程受控**，否则 agent 的 `updateDataModel` 不会反映到界面：

```vue
<!-- 对 -->
<Input :value="model.form.name" @value-change="(v) => set('/form/name', v)" />

<!-- 错：agent 改数据后界面不动 -->
<Input :default-value="model.form.name" />
```

### 5.2 三条纪律

| 纪律 | 原因 |
| --- | --- |
| 写入统一走 `set(path, value)`，只改 dataModel | 单一真相源；避免组件本地态与模型分叉 |
| 在 `@xxx-change` 里检查 `details.cancel()` | 校验失败（`@checks` 不通过）时阻止回写，组件会自动回滚显示 |
| 区分 `details.source` | `"agent"` 表示来自 `createAgent` 的写入，需要与 A2UI 的 `action` 去重，否则会 ping-pong |

### 5.3 已知缺口（必须在实现里做决策）

| 缺口 | 现象 | 建议 |
| --- | --- | --- |
| `Tabs` 没有选中索引 | agent 无法指定默认页 / 无法读当前页 | **已决策**：选中项是渲染器本地 `ref`，默认第一项（与官方 Lit 参考实现一致），不写回 dataModel；要指定默认页得先扩协议 |
| `Modal` 没有 open 状态 | agent 发的 `updateComponents` 关不掉已打开的弹窗 | **已决策**：`open` 是本地 `ref`，不写回 dataModel，`deleteSurface` 时随树卸载。协议本身无法让 agent 主动关闭已打开的弹窗——这是协议缺口，不是实现缺口 |
| 列表模板的相对路径 | `{"@path": "url"}` 相对当前项解析 | 递归时传递 `basePath`，解析器必须支持相对指针 |
| 无官方 Vue renderer | 升级 A2UI 小版本需自己跟 | 锁版本 + catalog parity 测试（见 §8） |

---

## 6. 安全边界对齐

A2UI 与 ui-sdk 各有一套"人必须在场"的机制，映射时要把两边接起来，而不是各管各的。

| 意图 | A2UI 侧 | ui-sdk 侧 | 接法 |
| --- | --- | --- | --- |
| 危险动作要人确认 | `requiresUserActivation: true` 的 renderer 函数 | `data-agent-confirm="删除了项目及其全部文件"` | 渲染该控件时同时打标记；A2UI 侧只允许 `rendererOnly` |
| 只能点，不能被 agent 调 | `allowedCallers: "rendererOnly"` | `details.source !== "agent"` 才执行 | 拒绝 agent 触发的 `act()` |
| 敏感字段不可读 | 无原生能力 | `data-agent-secret` | `TextField variant="obscured"` 自动加 |
| 不暴露给 agent | 无原生能力 | `data-agent-hidden` | 由 `@metadata.extensions` 标注（如 `com_acme_agentHidden`） |
| 媒体 URL 安全 | `Image`/`Video`/`AudioPlayer` 只允许 `http:`/`https:`/`data:`/相对路径，且 `http(s)` 必须带 `//` 与 host | — | 在 `<img>`/`<video>` 渲染前做同样的 scheme 校验，**不要只依赖浏览器** |
| 组件白名单 | agent 只能引用 catalog 里声明的组件和函数 | — | registry 里不存在的名字直接丢弃并回 `error` |

---

## 7. 自定义 catalog：ui-sdk 的增量能力

basic catalog 只有 18 个组件，本项目能提供的表达力远不止这些。建议**分批**扩展 —— catalog schema 会进系统提示，组件越多 prompt token 越贵（官方用 Express DSL 把生成 token 降了约 63%，但 schema 本身仍然计费）。

### 建议的首批扩展（6 个）

| 自定义组件 | 组合 | 为什么值得加 |
| --- | --- | --- |
| `Select` | `Select` + 触发器/内容/项 | 选项 > 8 个时比 `ChoicePicker` 省空间 |
| `Combobox` | `Combobox` + `ComboboxInput` + `ComboboxContent` | 可搜索的选择，`filterable` 的正解 |
| `AlertDialog` | `AlertDialog` + `AlertDialogContent` + `AlertDialogClose` | 破坏性确认的标准形态 |
| `Toast` | `createToaster` + `ToastRegion` + `Toast` | agent 执行结果的非阻塞反馈 |
| `Accordion` | `Accordion` + `AccordionItem` + `AccordionHeader` + `AccordionTrigger` + `AccordionPanel` | 长表单分组 |
| `DataTable` | `@tanstack/vue-table` + 项目里的表格 primitive | 本项目已有能力，basic catalog 完全没有 |

先不要加的：`Carousel`、`ColorPicker`、`ImageCropper`、`Waterfall`、`Tree` —— 场景窄，token 成本不划算。

### catalog 片段（v1.0 格式）

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://example.com/catalogs/ui-sdk/v1/catalog.json",
  "catalogId": "https://example.com/catalogs/ui-sdk/v1/catalog.json",
  "protocolVersion": "1.0",
  "title": "ui-sdk for Vue",
  "instructions": "所有输入类组件必须提供 label（同时作为无障碍名称）。破坏性动作使用 alert 变体的 Button，不要用普通 Button。",
  "components": {
    "Select": {
      "type": "object",
      "description": "从弹出的列表中选择一个值。选项超过 8 个时优先使用。",
      "properties": {
        "component": { "const": "Select" },
        "label": { "$ref": "common_types.json#/$defs/DynamicString" },
        "options": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "label": { "$ref": "common_types.json#/$defs/DynamicString" },
              "value": { "type": "string" }
            },
            "required": ["label", "value"],
            "additionalProperties": false
          }
        },
        "value": { "$ref": "common_types.json#/$defs/DynamicString" },
        "placeholder": { "$ref": "common_types.json#/$defs/DynamicString" },
        "required": { "type": "boolean", "default": false },
        "onChange": { "$ref": "common_types.json#/$defs/Action" }
      },
      "required": ["component", "label", "options", "value"]
    }
  },
  "$defs": {
    "anyComponent": {
      "oneOf": [{ "$ref": "#/components/Select" }],
      "discriminator": { "propertyName": "component" }
    },
    "anyFunction": { "not": {} }
  }
}
```

要点：`$defs.anyComponent` 必须列全，否则校验器不认；`$ref` 只能指向本地 `#/…` 或白名单 `common_types.json#/$defs/…`，不能跨 catalog 引用。

---

## 8. 落地路线

| 阶段 | 范围 | 验收 |
| --- | --- | --- |
| **P0 骨架**（1~2 天） | `MessageProcessor` + registry + `ComponentHost`；实现 `Text` `Column` `Button` | 手工灌一条 `createSurface`，屏幕上出现文字和按钮；点击发出 `action`（用 spy 断言 payload 的 `name`/`context`） |
| **P1 表单闭环**（2~3 天） | `TextField` `CheckBox` `Slider` + `@path` 双向 + `@checks` | vitest + jsdom：`updateDataModel` 后输入框值变化；输入后 dataModel 变化；违反 `length` 时 `FieldError` 出现且 `cancel()` 生效 |
| **P2 容器**（2~3 天） | `Card` `List`（含模板）`Tabs` `Modal` `Divider` `Row` | 模板列表渲染 N 项、`@index` 正确；`deleteSurface` 后 DOM 清空；`updateComponents` 只替换目标节点 |
| **P3 扩展 catalog**（按需） | `Select` `Combobox` `Toast` + 首个 `requiresUserActivation` 函数 | `openUrl` 只能由真实点击触发；agent 直接 `callRendererFunction` 被拒 |

每阶段都要跑一个 **catalog parity 测试**：`Catalog.fromJson(读 catalog.json)` 与本项目代码里注册的组件/函数名集合一致，防止 schema 与实现漂移。

---

## 9. 代码骨架

```
src/a2ui/
  catalog/
    ui-sdk.v1.json        # §7 的 catalog（进 prompt 的那份）
  registry.ts             # 组件名 → Vue 组件
  surface.ts              # MessageProcessor 封装 + 响应式桥
  functions.ts            # 14 个内置函数 + 自定义
  components/
    A2uiText.vue
    A2uiButton.vue
    A2uiTextField.vue
    A2uiChoicePicker.vue
    …
  ComponentHost.vue       # 递归渲染入口
```

### registry

```ts
// src/a2ui/registry.ts
import type { Component } from "vue"
import A2uiText from "./components/A2uiText.vue"
import A2uiButton from "./components/A2uiButton.vue"
import A2uiTextField from "./components/A2uiTextField.vue"

export const registry: Record<string, Component> = {
  Text: A2uiText,
  Button: A2uiButton,
  TextField: A2uiTextField,
}
```

### 递归宿主

```vue
<!-- src/a2ui/ComponentHost.vue -->
<script setup lang="ts">
import { computed } from "vue"
import { registry } from "./registry"
import type { A2uiNode, SurfaceHandle } from "./surface"

const props = defineProps<{ node: A2uiNode; surface: SurfaceHandle; basePath?: string }>()

const impl = computed(() => registry[props.node.component])
// 未声明的组件直接丢弃：catalog 白名单之外的东西不渲染
const known = computed(() => Boolean(impl.value))
</script>

<template>
  <component
    :is="impl"
    v-if="known"
    v-bind="surface.props(node, basePath)"
    @action="surface.dispatch(node.id, $event)"
    @change="(path, value) => surface.set(path, value)"
  />
</template>
```

`A2uiNode` / `SurfaceHandle` 是本方案定义的接口（**不是 `web_core` 的导出**）。`SurfaceHandle` 需要四个方法：`props(node, basePath)`（解析 Dynamic* 并保持响应式）、`children(node)`、`set(path, value)`、`dispatch(id, action)`。

### 与 agent bridge 共用一份真相

```ts
// src/a2ui/agent.ts
import { createAgent, registerTools } from "@ui-sdk/vue/agent"

export const agent = createAgent({
  allow: (step, { signal }) => {
    // data-agent-confirm 标记的动作，转给人确认
    return step.confirm ? askThePerson(step.confirm, { signal }) : true
  },
})

// 浏览器里还想要 WebMCP 时：
// registerTools(agent, { allow: () => true })
```

---

## 10. 风险与边界

| 风险 | 说明 | 缓解 |
| --- | --- | --- |
| **无官方 Vue 渲染器** | 官方只有 React / Angular / Lit / Flutter / SwiftUI；Compose 还停在 0.9.1 | 锁定 `@a2ui/web_core` 版本；把 Vue 绑定层收敛在 `src/a2ui` 一个目录，便于将来替换 |
| **v0.9.1 兼容** | Jetpack Compose 与 Gemini Enterprise 目前仍是 0.9.1；若同时对接，`path`/`accessibility`/`checks` 没有 `@` 前缀 | 解析层做版本分支（读 `version` 字段），只在 1.0 路径上启用 `@` 语义 |
| **token 成本** | catalog schema 进系统提示，`instructions` 也进 | 扩展组件分批上；用 Express DSL 作为默认输出格式 |
| **Markdown / 图标** | `Text` 要 Markdown 渲染，`Icon` 要 64 个枚举映射 | 新增 `markdown-it`、`@lucide/vue` 两个依赖 |
| **表单校验语义差异** | `@checks` 返回 `{valid, message}`；ui-sdk 用原生约束 + `invalid` | 不要试图把 `@checks` 翻译成 `required`/`pattern`（`regex` 方言不同），统一在 JS 里求值后传给 `Field :invalid` |
| **样式** | 本项目固定浅色、`--ui-radius: 0.5rem`；A2UI 1.0 已移除 `theme`，视觉全交给宿主 | 不实现 `surfaceProperties`，直接用项目既有 token |

---

## 附：一句话总结

A2UI 负责"agent 描述什么"，ui-sdk 负责"怎么长得像我们的产品、怎么对人和 agent 都可操作"。映射的难点不在协议，而在**受控状态回写**、**容器组件的隐式状态**、以及**两套安全机制要对齐成一套权限矩阵**。
