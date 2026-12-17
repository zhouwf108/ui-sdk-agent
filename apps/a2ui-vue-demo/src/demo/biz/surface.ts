import type { DemoSurface } from "../surfaces"
import { BIZ_CATALOG_ID } from "./catalog"

/**
 * 第 5 块 surface：它用的是**自己的** catalogId。
 *
 * 一个 surface 只能使用它 catalog 里声明过的组件 —— 所以这块屏里没有 Text / Row / Column，
 * 全部是宿主自建的三个业务组件。把 `catalogId` 换掉，就等于换了一套「agent 可以生成什么」的词汇表。
 */
export const bizSurface: DemoSurface = {
  id: "biz",
  title: "自定义 catalog：业务组件",
  summary: "defineCatalog / catalogFromRegistry + 三个自建组件，走 addCatalog 进入能力声明",
  covers: ["LogisticsBoard", "ShipmentTracker", "PriorityPicker"],
  catalogId: BIZ_CATALOG_ID,
  dataModel: {
    orderNo: "SF-7788-2026",
    carrier: "顺丰速运 · 冷链",
    status: "inTransit",
    progress: 62,
    priority: "normal",
  },
  components: [
    { id: "root", component: "LogisticsBoard", title: "运单跟踪", children: ["tracker", "priority"] },
    {
      id: "tracker",
      component: "ShipmentTracker",
      orderNo: { "@path": "/orderNo" },
      carrier: "顺丰速运 · 冷链",
      status: { "@path": "/status" },
      progress: { "@path": "/progress" },
      steps: [
        { label: "已揽收 · 杭州转运中心", time: "12-15 09:20", done: true },
        { label: "运输中 · 已发往上海", time: "12-16 03:40", done: true },
        { label: "派送中 · 上海徐汇", time: "预计 12-17", done: false },
        { label: "已签收", done: false },
      ],
      action: {
        event: {
          name: "track-shipment",
          context: { orderNo: { "@path": "/orderNo" }, priority: { "@path": "/priority" } },
        },
      },
    },
    {
      id: "priority",
      component: "PriorityPicker",
      label: "处理优先级",
      value: { "@path": "/priority" },
      options: [
        { label: "普通", value: "normal" },
        { label: "加急", value: "urgent" },
        { label: "冷链优先", value: "cold-chain" },
      ],
    },
  ],
}

/**
 * 第 6 块 surface：语义组件。
 *
 * 同一个 catalog 里再放三个"固定构图"组件 —— 它们的间距写在组件内部，不读
 * `--a2ui-row-gap` / `--a2ui-column-gap`。这一屏是用来对照的：协议 Expression 表达不出
 * "图标和文字之间 6px、并排字段之间 12px"，那就把这段构图收成一个组件。
 */
export const bizLayoutSurface: DemoSurface = {
  id: "biz-layout",
  title: "语义组件：间距写在组件里",
  summary: "IconText / FormSection / ActionBar 自带间距与构图，不再靠 --a2ui-*-gap 逐处特例",
  covers: ["LogisticsBoard", "IconText", "FormSection", "PriorityPicker", "ActionBar"],
  catalogId: BIZ_CATALOG_ID,
  dataModel: { priority: "urgent" },
  components: [
    {
      id: "root",
      component: "LogisticsBoard",
      title: "语义组件：间距写在组件里",
      children: ["intro", "shipping", "handling"],
    },
    {
      id: "intro",
      component: "IconText",
      icon: "check",
      text: "这三段构图以前只能拼 Row / Column，间距被一个全局变量一刀切。",
    },
    {
      id: "shipping",
      component: "FormSection",
      title: "运输信息",
      description: "组内字段 10px、标题与字段 12px，都由组件自己定",
      children: ["carrier", "eta"],
    },
    {
      id: "carrier",
      component: "IconText",
      icon: "star",
      text: "承运商：顺丰速运 · 冷链",
    },
    {
      id: "eta",
      component: "IconText",
      icon: "warning",
      text: "预计 12-17 送达",
      muted: true,
    },
    {
      id: "handling",
      component: "FormSection",
      title: "处理方式",
      children: ["priority", "actions"],
    },
    {
      id: "priority",
      component: "PriorityPicker",
      label: "处理优先级",
      value: { "@path": "/priority" },
      options: [
        { label: "普通", value: "normal" },
        { label: "加急", value: "urgent" },
        { label: "冷链优先", value: "cold-chain" },
      ],
    },
    {
      id: "actions",
      component: "ActionBar",
      primaryLabel: "确认处理",
      primaryAction: {
        event: {
          name: "confirm-handling",
          context: { priority: { "@path": "/priority" } },
        },
      },
      secondaryLabel: "稍后",
      secondaryAction: { event: { name: "snooze-handling" } },
    },
  ],
}
