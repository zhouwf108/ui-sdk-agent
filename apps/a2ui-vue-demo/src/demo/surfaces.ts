import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/vue"
import { bizLayoutSurface, bizSurface } from "./biz/surface"

/** 一份 A2UI 组件 JSON。故意用宽松类型：它来自 agent，不是宿主手写的强类型模型。 */
export type A2uiNodeJson = Record<string, unknown>

export interface DemoSurface {
  id: string
  title: string
  summary: string
  /** 高亮这一屏覆盖到的 A2UI 组件名，方便对照 catalog。 */
  covers: string[]
  /**
   * 这块 surface 用的 catalog。不传就是 basic catalog；
   * 自定义 catalog 的业务 surface 必须写自己那个，否则组件名不在白名单里会被整条拒绝。
   */
  catalogId?: string
  dataModel: Record<string, unknown>
  components: A2uiNodeJson[]
}

/** 把一份 surface 定义翻成可以直接投给 `a2ui.process()` 的消息。 */
export function createSurfaceMessages(surface: DemoSurface): unknown[] {
  return [
    {
      version: "1.0",
      createSurface: {
        surfaceId: surface.id,
        catalogId: surface.catalogId ?? UI_SDK_CATALOG_ID,
        dataModel: structuredClone(surface.dataModel),
        components: surface.components,
      },
    },
  ]
}

/* ────────────────────────────────────────────────────────────────────────────
 * 1. checkout：表单簇。TextField 的四种 variant、CheckBox、ChoicePicker 的
 *    单选/多选/可过滤、Slider、DateTimeInput 的日期与时间、Button 的 action 与
 *    @checks 校验失败态。
 * ──────────────────────────────────────────────────────────────────────────── */

const checkoutComponents: A2uiNodeJson[] = [
  {
    id: "root",
    component: "Column",
    children: [
      "headRow",
      "hint",
      "divider",
      "name",
      "email",
      "quantity",
      "code",
      "notes",
      "agree",
      "delivery",
      "addons",
      "budget",
      "date",
      "time",
      "actions",
    ],
  },
  {
    id: "headRow",
    component: "Row",
    align: "center",
    children: ["headIcon", "headTitle", "headBadge"],
  },
  { id: "headIcon", component: "Icon", name: "shoppingCart" },
  { id: "headTitle", component: "Text", text: "结账信息" },
  {
    id: "headBadge",
    component: "Text",
    text: "由 agent 生成",
    variant: "caption",
    weight: 1,
  },
  {
    id: "hint",
    component: "Text",
    text: "所有输入都写回 A2UI dataModel；右侧面板可以读出来，也可以让 agent 直接改。",
    variant: "caption",
  },
  { id: "divider", component: "Divider", axis: "horizontal" },

  {
    id: "name",
    component: "TextField",
    label: "收件人",
    value: { "@path": "/name" },
    placeholder: "请输入姓名",
    "@checks": [
      {
        condition: { "@call": "length", args: { value: { "@path": "/name" }, min: 2 } },
        message: "至少 2 个字",
      },
    ],
  },
  {
    id: "email",
    component: "TextField",
    label: "邮箱",
    value: { "@path": "/email" },
    placeholder: "you@example.com",
    "@checks": [
      {
        condition: { "@call": "email", args: { value: { "@path": "/email" } } },
        message: "邮箱格式不正确",
      },
    ],
  },
  {
    id: "quantity",
    component: "TextField",
    label: "件数",
    value: { "@path": "/quantity" },
    variant: "number",
    "@checks": [
      {
        condition: { "@call": "numeric", args: { value: { "@path": "/quantity" }, min: 1, max: 20 } },
        message: "1–20 件",
      },
    ],
  },
  {
    id: "code",
    component: "TextField",
    label: "取货码",
    value: { "@path": "/code" },
    variant: "obscured",
    placeholder: "6 位数字",
    "@checks": [
      {
        condition: {
          "@call": "length",
          args: { value: { "@path": "/code" }, min: 6, max: 6 },
        },
        message: "取货码是 6 位数字",
      },
    ],
  },
  {
    id: "notes",
    component: "TextField",
    label: "备注",
    value: { "@path": "/notes" },
    variant: "longText",
    placeholder: "可留空，例如放到门口",
  },
  {
    id: "agree",
    component: "CheckBox",
    label: "我已阅读并同意配送条款",
    value: { "@path": "/agree" },
  },

  {
    id: "delivery",
    component: "ChoicePicker",
    label: "配送方式",
    variant: "mutuallyExclusive",
    options: [
      { label: "标准配送（3 天）", value: "standard" },
      { label: "次日达", value: "express" },
      { label: "门店自提", value: "pickup" },
    ],
    value: { "@path": "/delivery" },
  },
  {
    id: "addons",
    component: "ChoicePicker",
    label: "附加服务",
    variant: "multipleSelection",
    filterable: true,
    options: [
      { label: "礼品包装", value: "gift" },
      { label: "保价", value: "insurance" },
      { label: "电子发票", value: "invoice" },
      { label: "延时收货", value: "delay" },
    ],
    value: { "@path": "/addons" },
  },

  {
    id: "budget",
    component: "Slider",
    label: "预算上限（元）",
    min: 0,
    max: 2000,
    steps: 9,
    value: { "@path": "/budget" },
  },

  {
    id: "date",
    component: "DateTimeInput",
    label: "送达日期",
    enableDate: true,
    min: "2026-12-11",
    value: { "@path": "/date" },
  },
  {
    id: "time",
    component: "DateTimeInput",
    label: "送达时间",
    enableTime: true,
    value: { "@path": "/time" },
  },

  { id: "actions", component: "Row", align: "center", children: ["submit", "reset"] },
  {
    id: "submit",
    component: "Button",
    variant: "primary",
    child: "submitLabel",
    "@accessibility": { label: "提交订单", description: "把表单内容作为 action 发给 agent" },
    action: {
      event: {
        name: "submit-order",
        context: {
          name: { "@path": "/name" },
          email: { "@path": "/email" },
          quantity: { "@path": "/quantity" },
          delivery: { "@path": "/delivery" },
          addons: { "@path": "/addons" },
          budget: { "@path": "/budget" },
          date: { "@path": "/date" },
          time: { "@path": "/time" },
        },
      },
    },
  },
  { id: "submitLabel", component: "Text", text: "提交订单" },
  {
    id: "reset",
    component: "Button",
    variant: "borderless",
    child: "resetLabel",
    action: { event: { name: "reset-form" } },
  },
  { id: "resetLabel", component: "Text", text: "重置" },
]

/* ────────────────────────────────────────────────────────────────────────────
 * 2. gallery：容器与展示。Card / Row / Column / Divider / Icon / Image /
 *    Video / AudioPlayer / Tabs / Modal。
 * ──────────────────────────────────────────────────────────────────────────── */

const galleryComponents: A2uiNodeJson[] = [
  { id: "root", component: "Column", children: ["heroCard", "spacerDivider", "tabs"] },

  { id: "heroCard", component: "Card", child: "heroBody" },
  {
    id: "heroBody",
    component: "Column",
    children: ["heroHead", "heroText", "heroHint", "heroImage"],
  },
  {
    id: "heroHead",
    component: "Row",
    align: "center",
    justify: "spaceBetween",
    children: ["heroIcon", "heroTitle", "heroMore"],
  },
  { id: "heroIcon", component: "Icon", name: "home" },
  { id: "heroTitle", component: "Text", text: "今日概览", weight: 1 },
  { id: "heroMore", component: "Icon", name: "moreVert" },
  {
    id: "heroText",
    component: "Text",
    text: "这段文字、图标、插画、标签页和弹窗都来自同一份 A2UI JSON。",
  },
  {
    id: "heroHint",
    component: "Text",
    text: "渲染器不含任何 CSS：卡片、间距、颜色由这个页面自己的样式负责。",
    variant: "caption",
  },
  {
    id: "heroImage",
    component: "Image",
    url: "/a2ui-preview.svg",
    description: "A2UI 渲染器示意插画",
    fit: "cover",
    variant: "largeFeature",
  },

  { id: "spacerDivider", component: "Divider", axis: "horizontal" },

  {
    id: "tabs",
    component: "Tabs",
    tabs: [
      { title: "文字", child: "tabText" },
      { title: "媒体", child: "tabMedia" },
      { title: "分享", child: "tabShare" },
    ],
  },

  { id: "tabText", component: "Column", children: ["tabTextA", "tabTextB"] },
  {
    id: "tabTextA",
    component: "Text",
    text: "Tabs 的选中项是本地视图状态：协议里没有 selected 字段，所以切换标签页不会写 dataModel。",
  },
  {
    id: "tabTextB",
    component: "Text",
    text: "默认选中第一页，与官方 Lit 参考实现一致。",
    variant: "caption",
  },

  { id: "tabMedia", component: "Column", children: ["mediaVideo", "mediaAudio", "mediaHint"] },
  {
    id: "mediaVideo",
    component: "Video",
    url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  },
  {
    id: "mediaAudio",
    component: "AudioPlayer",
    url: "https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3",
    description: "示例音频（需联网）",
  },
  {
    id: "mediaHint",
    component: "Text",
    text: "Video / AudioPlayer 只接受 http(s)、data:image|video|audio 与相对路径，其余 URL 直接不渲染。",
    variant: "caption",
  },

  { id: "tabShare", component: "Column", children: ["shareText", "shareModal"] },
  {
    id: "shareText",
    component: "Text",
    text: "点下面的按钮会打开 Modal。打开/关闭同样是本地状态；内容里的文字会成为 dialog 的 text。",
  },
  { id: "shareModal", component: "Modal", trigger: "shareTrigger", content: "shareBody" },
  {
    id: "shareTrigger",
    component: "Button",
    variant: "primary",
    child: "shareTriggerLabel",
    action: { event: { name: "open-share" } },
  },
  { id: "shareTriggerLabel", component: "Text", text: "分享这个界面" },
  { id: "shareBody", component: "Column", children: ["shareTitle", "shareCopy", "shareLink"] },
  {
    id: "shareTitle",
    component: "Text",
    text: "分享链接已复制到剪贴板（示例）",
  },
  {
    id: "shareCopy",
    component: "Text",
    text: "agent 可以从 snapshot 里读到这段文字和关闭按钮。",
    variant: "caption",
  },
  {
    id: "shareLink",
    component: "Button",
    variant: "borderless",
    child: "shareLinkLabel",
    action: { event: { name: "copy-link" } },
  },
  { id: "shareLinkLabel", component: "Text", text: "再复制一次" },
]

/* ────────────────────────────────────────────────────────────────────────────
 * 3. metrics：数据驱动。List 的模板 child、相对路径绑定、Icon 的 DataBinding、
 *    formatString / formatCurrency 函数，以及 updateDataModel 追加行。
 * ──────────────────────────────────────────────────────────────────────────── */

const metricsComponents: A2uiNodeJson[] = [
  { id: "root", component: "Column", children: ["metricsHead", "metricsHint", "metricsDivider", "metricsList", "metricsFoot"] },

  { id: "metricsHead", component: "Row", align: "center", children: ["metricsIcon", "metricsTitle"] },
  { id: "metricsIcon", component: "Icon", name: "check" },
  { id: "metricsTitle", component: "Text", text: "实现覆盖（数据驱动）" },
  {
    id: "metricsHint",
    component: "Text",
    text: "List 用 { componentId, path } 模板重复渲染 dataModel 里的数组；下面这张表每次 updateDataModel 都会重排。",
    variant: "caption",
  },
  { id: "metricsDivider", component: "Divider", axis: "horizontal" },

  {
    id: "metricsList",
    component: "List",
    direction: "vertical",
    children: { componentId: "metricRow", path: "/metrics" },
  },
  { id: "metricRow", component: "Row", align: "center", justify: "spaceBetween", children: ["metricLeft", "metricValue"] },
  { id: "metricLeft", component: "Row", align: "center", children: ["metricIcon", "metricLabel"] },
  // Icon 的 name 也接受 DataBinding：图标由数据决定，而不是写死在 JSON 里。
  { id: "metricIcon", component: "Icon", name: { "@path": "icon" } },
  { id: "metricLabel", component: "Text", text: { "@path": "label" } },
  {
    id: "metricValue",
    component: "Text",
    text: { "@call": "formatString", args: { value: "${value} / ${total}" } },
  },

  { id: "metricsFoot", component: "Row", align: "center", children: ["footLabel", "footDivider", "footValue"] },
  { id: "footLabel", component: "Text", text: "本月节省", variant: "caption" },
  { id: "footDivider", component: "Divider", axis: "vertical" },
  {
    id: "footValue",
    component: "Text",
    text: { "@call": "formatCurrency", args: { value: { "@path": "/saved" }, currency: "CNY" } },
    weight: 1,
  },
]

/* ────────────────────────────────────────────────────────────────────────────
 * 4. rpc：双向 RPC。Button 的 action 是 functionCall，函数只在 agent 侧存在；
 *    回执与结果更新都由「agent」侧发回。这也是唯一需要派生 catalog 的一屏。
 * ──────────────────────────────────────────────────────────────────────────── */

const rpcComponents: A2uiNodeJson[] = [
  { id: "root", component: "Column", children: ["rpcHead", "rpcHint", "rpcDivider", "rpcForm", "rpcResult"] },

  { id: "rpcHead", component: "Row", align: "center", children: ["rpcIcon", "rpcTitle"] },
  { id: "rpcIcon", component: "Icon", name: "person" },
  { id: "rpcTitle", component: "Text", text: "双向 RPC：本地没实现的函数交给 agent" },
  {
    id: "rpcHint",
    component: "Text",
    text: "lookupCustomer 只声明签名、没有本地实现。点按钮后渲染器发出 callAgentFunction，agent 回 agentFunctionResponse 结掉挂起调用，再用 updateDataModel 写回结果。",
    variant: "caption",
  },
  { id: "rpcDivider", component: "Divider", axis: "horizontal" },

  { id: "rpcForm", component: "Column", children: ["rpcInput", "rpcActions"] },
  {
    id: "rpcInput",
    component: "TextField",
    label: "客户号",
    value: { "@path": "/customerId" },
    placeholder: "C-1001",
  },
  { id: "rpcActions", component: "Row", align: "center", children: ["rpcLookup", "rpcSpacer", "rpcCancel"] },
  {
    id: "rpcLookup",
    component: "Button",
    variant: "primary",
    child: "rpcLookupLabel",
    action: {
      functionCall: {
        "@call": "lookupCustomer",
        args: { id: { "@path": "/customerId" } },
      },
    },
  },
  { id: "rpcLookupLabel", component: "Text", text: "查询客户" },
  { id: "rpcSpacer", component: "Text", text: "", weight: 1 },
  {
    id: "rpcCancel",
    component: "Button",
    variant: "borderless",
    child: "rpcCancelLabel",
    action: { event: { name: "reset-customer" } },
  },
  { id: "rpcCancelLabel", component: "Text", text: "清空结果" },

  { id: "rpcResult", component: "Column", children: ["rpcName", "rpcTier"] },
  { id: "rpcName", component: "Text", text: { "@path": "/customerName" }, weight: 1 },
  { id: "rpcTier", component: "Text", text: { "@path": "/customerTier" }, variant: "caption" },
]

export const demoSurfaces: DemoSurface[] = [
  {
    id: "checkout",
    title: "表单与校验",
    summary: "TextField ×4 / CheckBox / ChoicePicker ×2 / Slider / DateTimeInput ×2 / Button",
    covers: [
      "TextField",
      "CheckBox",
      "ChoicePicker",
      "Slider",
      "DateTimeInput",
      "Button",
      "Row",
      "Column",
      "Divider",
      "Icon",
      "Text",
    ],
    dataModel: {
      name: "林小满",
      email: "linxm@example.com",
      quantity: 2,
      code: "882014",
      notes: "",
      agree: false,
      delivery: ["standard"],
      addons: ["gift"],
      budget: 750,
      date: "2026-12-18",
      time: "14:30",
    },
    components: checkoutComponents,
  },
  {
    id: "gallery",
    title: "容器、媒体与浮层",
    summary: "Card / Row / Column / Divider / Icon / Image / Video / AudioPlayer / Tabs / Modal",
    covers: [
      "Card",
      "Row",
      "Column",
      "Divider",
      "Icon",
      "Image",
      "Video",
      "AudioPlayer",
      "Tabs",
      "Modal",
      "Text",
      "Button",
    ],
    dataModel: {},
    components: galleryComponents,
  },
  {
    id: "metrics",
    title: "数据驱动列表",
    summary: "List 模板 / Icon DataBinding / formatString / formatCurrency / 竖向 Divider",
    covers: ["List", "Row", "Column", "Divider", "Icon", "Text"],
    dataModel: {
      saved: 12800,
      metrics: [
        { icon: "check", label: "catalog 组件", value: 18, total: 18 },
        { icon: "star", label: "catalog 函数", value: 14, total: 14 },
        { icon: "warning", label: "已知协议缺口", value: 2, total: 2 },
      ],
    },
    components: metricsComponents,
  },
  {
    id: "rpc",
    title: "双向 RPC",
    summary: "Button 的 functionCall 路由到 agent / agentFunctionResponse / updateDataModel 回写",
    covers: ["Button", "TextField", "Row", "Column", "Divider", "Icon", "Text"],
    dataModel: {
      customerId: "C-1001",
      customerName: "（还没查询）",
      customerTier: "点「查询客户」：请求会先发给 agent，回执到了按钮才结束 pending。",
    },
    components: rpcComponents,
  },
]

/** 「模拟 agent 追加一行」用的数据。 */
export const extraMetric = {
  icon: "add",
  label: "agent 追加的指标",
  value: 1,
  total: 1,
}

/**
 * 页面实际投递的全部 surface：四块 basic catalog 的，加两块自定义 catalog 的。
 *
 * `demoSurfaces` 保持只含 basic 那四块：消费者测试用它来断言「18 个组件都覆盖到了」，
 * 掺进业务 surface 会让那条断言失真。
 */
export const allSurfaces: DemoSurface[] = [...demoSurfaces, bizSurface, bizLayoutSurface]
