import {
  ComponentRegistry,
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  defineA2uiComponent,
} from "@ui-sdk-a2ui/vue"
import type { A2uiComponentDefinition } from "@ui-sdk-a2ui/vue"
import ActionBar from "./ActionBar.vue"
import FormSection from "./FormSection.vue"
import IconText from "./IconText.vue"
import LogisticsBoard from "./LogisticsBoard.vue"
import PriorityPicker from "./PriorityPicker.vue"
import ShipmentTracker from "./ShipmentTracker.vue"

/**
 * 自定义 catalog 的完整闭环（demo 版）：
 *
 * 1. `defineA2uiComponent({ name, component, schema })` —— 组件与它的 schema 写在一起；
 * 2. `catalogFromRegistry()` —— 从注册表里生成 1.0 catalog 文档，不手抄第二份 schema；
 * 3. `assertCatalogMatchesRegistry()` —— 启动自检，catalog 与注册表必须一一对应；
 * 4. `store.addCatalog(catalog.toCatalog())` —— 之后 `getRendererCapabilities()` 会把它报给 agent。
 *
 * schema 只写显式的 JSON Schema 片段（或引用协议自带的 `common_types.json#/$defs/...`），
 * 本包不做 TS 类型 → JSON Schema 的推导：那样会变成自制 DSL，报错栈和协议演进都会失控。
 */

export const BIZ_CATALOG_ID = "https://example.com/catalogs/logistics.json"

/** 三个组件的属性定义，同时供注册表与 catalog 使用。 */
const boardSchema = {
  description: "物流看板：标题 + 一组子组件（A2UI 的 children）。",
  properties: {
    title: { type: "string" },
    children: { $ref: "common_types.json#/$defs/ChildList" },
  },
  required: ["title"],
} as const

const trackerSchema = {
  description: "物流进度卡片：单号、承运商、状态、进度与节点，可选一个 action 按钮。",
  properties: {
    orderNo: { $ref: "common_types.json#/$defs/DynamicString" },
    carrier: { type: "string" },
    /**
     * 想同时保留枚举约束和 `{"@path": ...}` 绑定，就必须自己写 `oneOf`：
     * `common_types.json` 里的 `DynamicString` 已含 `DataBinding`，但它是纯字符串，
     * 拿不到 enum —— 只写 `{ type: "string", enum: [...] }` 的话，绑定会被判成"不是字符串"。
     */
    status: {
      oneOf: [
        { type: "string", enum: ["picking", "inTransit", "outForDelivery", "delivered"] },
        { $ref: "common_types.json#/$defs/DataBinding" },
      ],
    },
    progress: { $ref: "common_types.json#/$defs/DynamicNumber" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          time: { type: "string" },
          done: { type: "boolean" },
        },
        required: ["label"],
      },
    },
    action: { $ref: "common_types.json#/$defs/Action" },
  },
  required: ["orderNo"],
} as const

const prioritySchema = {
  description: "处理优先级选择器：点击写回 DynamicString 绑定。",
  properties: {
    label: { type: "string" },
    value: { $ref: "common_types.json#/$defs/DynamicString" },
    options: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          value: { type: "string" },
        },
        required: ["label", "value"],
      },
    },
  },
  required: ["label", "value"],
} as const

/** 语义组件：固定构图 + 固定间距，间距写在组件里，不吃全局的 `--a2ui-*-gap`。 */
const iconTextSchema = {
  description: "图标 + 文字一行：间距与对齐由组件决定，icon / text 都可以绑 dataModel。",
  properties: {
    icon: { $ref: "common_types.json#/$defs/DynamicString" },
    text: { $ref: "common_types.json#/$defs/DynamicString" },
    muted: { type: "boolean" },
  },
  required: ["text"],
} as const

const formSectionSchema = {
  description:
    "表单分组：标题 + 一组字段（A2UI 的 children）。组内间距由组件给，组与组之间交给外层。",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    children: { $ref: "common_types.json#/$defs/ChildList" },
  },
  required: ["title"],
} as const

const actionBarSchema = {
  description:
    "操作条：次按钮在左、主按钮在右，右对齐、固定 8px。两个 Action 都声明在顶层，" +
    "点击后走与标准 Button 相同的出站链路。",
  properties: {
    primaryLabel: { type: "string" },
    primaryAction: { $ref: "common_types.json#/$defs/Action" },
    secondaryLabel: { type: "string" },
    secondaryAction: { $ref: "common_types.json#/$defs/Action" },
    align: { type: "string", enum: ["start", "end"] },
  },
} as const

/** 交给 `createA2ui({ components })` 的自定义组件。 */
export const bizComponents: readonly A2uiComponentDefinition[] = [
  defineA2uiComponent({ name: "LogisticsBoard", component: LogisticsBoard, schema: boardSchema }),
  defineA2uiComponent({ name: "ShipmentTracker", component: ShipmentTracker, schema: trackerSchema }),
  defineA2uiComponent({ name: "PriorityPicker", component: PriorityPicker, schema: prioritySchema }),
  defineA2uiComponent({ name: "IconText", component: IconText, schema: iconTextSchema }),
  defineA2uiComponent({ name: "FormSection", component: FormSection, schema: formSectionSchema }),
  defineA2uiComponent({ name: "ActionBar", component: ActionBar, schema: actionBarSchema }),
]

/** 只装自定义组件的注册表：`catalogFromRegistry` 与自检都以它为准。 */
const bizRegistry = new ComponentRegistry(bizComponents)

export const bizCatalog = catalogFromRegistry(bizRegistry, {
  id: BIZ_CATALOG_ID,
  title: "物流业务 catalog",
  description: "示例：在 basic catalog 之外自带一组业务组件与语义组件的独立 catalog。",
  instructions:
    "这张 surface 只能使用 LogisticsBoard / ShipmentTracker / PriorityPicker / IconText / FormSection / ActionBar。" +
    "orderNo 与 progress 可以写 {\"@path\": ...} 绑定 dataModel；priority 的 value 只有绑定才能写回。" +
    "FormSection 的 children 只能是本 catalog 的组件；ActionBar 的主次 Action 都写在顶层属性上。",
})

// 启动自检：少声明一个组件（agent 生成后渲染不了）或多声明一个（永远收不到 payload）都会在这里炸。
assertCatalogMatchesRegistry(bizCatalog, bizRegistry)
