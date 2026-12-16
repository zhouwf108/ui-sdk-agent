/**
 * 脚本模型：没有 key 时用它，输出的形态和真模型完全一样（散文 + `<a2ui-json>` 块）。
 *
 * 它不是为了"看起来像 AI"，而是为了让整条链路在没有网络、没有额度、结果需要确定的场合
 * 也能跑：`server/pipeline.test.mjs` 就是拿它当输入，验 prompt → 模型原文 → 解析 → A2UI 消息。
 *
 * 四套场景覆盖了这次要验的东西：
 *   expense  表单 + @checks 校验 + 提交回写 + functionCall 走 agent
 *   leave    选项 / 日期 / 数字，另一个业务形状
 *   metrics  一张 basic surface + 两张自建 catalog 的 surface（多 catalog 并存）
 *   menu     纯自建组件 OptionChips，点击进入其它场景
 */
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import { CHAT_CATALOG_ID } from "../shared/chat-catalog.mjs"

const CHUNK = 28
const DELAY_MS = 12

/** `createSurface` 的信封。`catalogId` 决定这张 surface 能用哪些组件名。 */
const surface = (surfaceId, components, options = {}) => ({
  version: "1.0",
  createSurface: {
    surfaceId,
    catalogId: options.catalogId ?? UI_SDK_CATALOG_ID,
    dataModel: options.dataModel ?? {},
    components,
  },
})

const setField = (surfaceId, path, value) => ({
  version: "1.0",
  updateDataModel: { surfaceId, path, value },
})

/* ── expense：差旅报销 ───────────────────────────────────────────────── */

function expense(surfaceId) {
  return [
    surface(
      surfaceId,
      [
        { id: "root", component: "Column", children: ["head", "hint", "rule", "city", "days", "amount", "reason", "status", "actions"] },
        { id: "head", component: "Text", text: "差旅报销" },
        {
          id: "hint",
          component: "Text",
          variant: "caption",
          text: "按你刚才说的先填好了，改完点提交；金额那栏有校验，可以直接试错。",
        },
        { id: "rule", component: "Divider" },
        { id: "city", component: "TextField", label: "出差城市", value: { "@path": "/city" } },
        { id: "days", component: "TextField", label: "出差天数", variant: "number", value: { "@path": "/days" } },
        {
          id: "amount",
          component: "TextField",
          label: "报销金额（元）",
          variant: "number",
          placeholder: "0.00",
          value: { "@path": "/amount" },
          "@checks": [
            {
              condition: { "@call": "numeric", args: { value: { "@path": "/amount" }, min: 1 } },
              message: "金额要填一个大于 0 的数字",
            },
          ],
        },
        { id: "reason", component: "TextField", label: "事由", variant: "longText", value: { "@path": "/reason" } },
        { id: "status", component: "Text", variant: "caption", text: { "@path": "/status" } },
        { id: "actions", component: "Row", align: "center", children: ["query", "submit", "cancel"] },
        {
          id: "query",
          component: "Button",
          variant: "borderless",
          child: "queryLabel",
          action: { functionCall: { "@call": "queryBudget", args: { city: { "@path": "/city" } } } },
        },
        { id: "queryLabel", component: "Text", text: "查部门预算" },
        {
          id: "submit",
          component: "Button",
          variant: "primary",
          child: "submitLabel",
          action: {
            event: {
              name: "submit-expense",
              userMessage: "提交差旅报销",
              context: {
                city: { "@path": "/city" },
                days: { "@path": "/days" },
                amount: { "@path": "/amount" },
                reason: { "@path": "/reason" },
              },
            },
          },
        },
        { id: "submitLabel", component: "Text", text: "提交审批" },
        { id: "cancel", component: "Button", variant: "borderless", child: "cancelLabel", action: { event: { name: "cancel" } } },
        { id: "cancelLabel", component: "Text", text: "先不填" },
      ],
      { dataModel: { city: "上海", days: "3", amount: "", reason: "", status: "" } },
    ),
  ]
}

/* ── leave：请假 ─────────────────────────────────────────────────────── */

function leave(surfaceId) {
  return [
    surface(
      surfaceId,
      [
        { id: "root", component: "Column", children: ["head", "hint", "rule", "type", "start", "days", "status", "actions"] },
        { id: "head", component: "Text", text: "请假申请" },
        { id: "hint", component: "Text", variant: "caption", text: "类型和日期都能在界面上改，改完直接提交。" },
        { id: "rule", component: "Divider" },
        {
          id: "type",
          component: "ChoicePicker",
          label: "假期类型",
          value: { "@path": "/leaveType" },
          options: [
            { label: "年假", value: "annual" },
            { label: "事假", value: "personal" },
            { label: "病假", value: "sick" },
          ],
        },
        { id: "start", component: "DateTimeInput", label: "开始日期", enableDate: true, value: { "@path": "/start" } },
        { id: "days", component: "TextField", label: "天数", variant: "number", value: { "@path": "/days" } },
        { id: "status", component: "Text", variant: "caption", text: { "@path": "/status" } },
        { id: "actions", component: "Row", align: "center", children: ["submit", "cancel"] },
        {
          id: "submit",
          component: "Button",
          variant: "primary",
          child: "submitLabel",
          action: {
            event: {
              name: "submit-leave",
              userMessage: "提交请假",
              context: {
                leaveType: { "@path": "/leaveType" },
                start: { "@path": "/start" },
                days: { "@path": "/days" },
              },
            },
          },
        },
        { id: "submitLabel", component: "Text", text: "提交给主管" },
        { id: "cancel", component: "Button", variant: "borderless", child: "cancelLabel", action: { event: { name: "cancel" } } },
        { id: "cancelLabel", component: "Text", text: "算了" },
      ],
      { dataModel: { leaveType: "annual", start: "", days: "1", status: "" } },
    ),
  ]
}

/* ── metrics：basic 容器 + 两张自建 catalog 的 surface ───────────────── */

function metrics(surfaceId) {
  return [
    surface(
      `${surfaceId}-text`,
      [
        { id: "root", component: "Column", children: ["head", "line1", "line2", "rule", "foot"] },
        { id: "head", component: "Text", text: "本周经营概览" },
        { id: "line1", component: "Text", text: "销售额 ¥128.4 万，环比 +12.4%；订单 3,182 单，环比 -2.1%。" },
        { id: "line2", component: "Text", text: "客单价基本持平，华东区贡献了 46% 的增量。" },
        { id: "rule", component: "Divider" },
        {
          id: "foot",
          component: "Text",
          variant: "caption",
          text: "下面两张卡片不是 basic catalog 的组件，是宿主自建 catalog 里的 StatGrid —— 名字能出现，说明能力声明送到了。",
        },
      ],
      { dataModel: {} },
    ),
    surface(
      `${surfaceId}-stats`,
      [
        {
          id: "root",
          component: "StatGrid",
          title: "关键指标",
          columns: 3,
          items: [
            { label: "销售额", value: "¥ 128.4 万", delta: "+12.4%", tone: "up" },
            { label: "订单数", value: "3,182", delta: "-2.1%", tone: "down" },
            { label: "客单价", value: "¥ 403", delta: "0.0%", tone: "flat" },
          ],
        },
      ],
      { catalogId: CHAT_CATALOG_ID, dataModel: {} },
    ),
  ]
}

/* ── menu：纯自建组件 ───────────────────────────────────────────────── */

function menu(surfaceId) {
  return [
    surface(
      `${surfaceId}-chips`,
      [
        {
          id: "root",
          component: "OptionChips",
          label: "想先看哪个？",
          value: { "@path": "/intent" },
          options: [
            { label: "差旅报销", value: "expense" },
            { label: "请假申请", value: "leave" },
            { label: "数据概览", value: "metrics" },
          ],
          action: { event: { name: "pick-intent", context: { value: { "@path": "/intent" } } } },
        },
      ],
      { catalogId: CHAT_CATALOG_ID, dataModel: { intent: "" } },
    ),
  ]
}

/* ── 出口 ───────────────────────────────────────────────────────────── */

const SCENARIOS = {
  expense: {
    match: /报销|差旅|出差|费用|发票/,
    prose: "好，我按「上海 3 天」这个常见组合先搭一张差旅报销单，你把金额和事由补上就能提交。",
    build: expense,
  },
  leave: {
    match: /请假|休假|年假|事假|病假/,
    prose: "请假单我做成能直接改的形式：类型、日期、天数都在界面上动，提交后走主管审批。",
    build: leave,
  },
  metrics: {
    match: /数据|销售|报表|指标|概览|业绩|经营/,
    prose: "先用一段文字说结论，再把三个关键指标做成卡片。卡片是宿主自建的组件，不是 basic catalog 里的。",
    build: metrics,
  },
}

function pickScenario(text) {
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    if (scenario.match.test(text)) return { name, ...scenario }
  }
  return {
    name: "menu",
    prose: "我可以现场给你搭几种界面。选一个看看，或者直接说需求，比如「帮我做个差旅报销单」。",
    build: menu,
  }
}

/** 把消息渲染成模型原文：散文 + `<a2ui-json>` 块（格式与真模型一致）。 */
function render(prose, messages) {
  const block = JSON.stringify(messages, null, 2)
  return `${prose}\n\n<a2ui-json>\n${block}\n</a2ui-json>\n`
}

function chips(text) {
  const pieces = []
  for (let i = 0; i < text.length; i += CHUNK) pieces.push(text.slice(i, i + CHUNK))
  return pieces
}

export function scriptedModel() {
  return {
    kind: "scripted",
    models: ["scripted"],
    defaultModel: "scripted",
    describe() {
      return { kind: "scripted", models: ["scripted"], defaultModel: "scripted" }
    },
    async *stream(_messages, options = {}) {
      const output = turnOutput(options.turn ?? {})
      for (const piece of chips(output)) {
        await new Promise((resolve) => setTimeout(resolve, DELAY_MS))
        yield piece
      }
    },
  }
}

/** @param {{kind?: string, text?: string, action?: any, sequence?: number}} turn */
export function turnOutput(turn) {
  const sequence = Number.isFinite(turn.sequence) ? turn.sequence : 1

  if (turn.kind === "action" && turn.action) {
    return renderAction(turn.action, sequence)
  }

  const text = String(turn.text ?? "")
  const scenario = pickScenario(text)
  return render(scenario.prose, scenario.build(`${scenario.name}-${sequence}`))
}

/** 动作回来之后：这一轮只回写数据模型，不重建界面。 */
function renderAction(action, sequence) {
  const surfaceId = String(action.surfaceId ?? "")

  if (action.name === "cancel") {
    return render("行，先留着不动。想继续随时说。", [setField(surfaceId, "/status", "已取消，没有提交")])
  }

  if (action.name === "submit-expense") {
    const amount = Number(action.context?.amount ?? 0)
    const summary = Number.isFinite(amount) && amount > 0 ? `金额 ¥${amount.toFixed(2)}，` : ""
    return render(
      `已提交（${summary}审批号 EXP-2026-0417），1 个工作日内到部门负责人。界面上那行状态是模型回写的，不是前端自己改的。`,
      [setField(surfaceId, "/status", "已提交 · EXP-2026-0417")],
    )
  }

  if (action.name === "submit-leave") {
    const days = action.context?.days ?? "1"
    return render(`请假 ${days} 天已提交给直属主管，审批通过后会同步到日历。`, [
      setField(surfaceId, "/status", `已提交给主管 · ${days} 天`),
    ])
  }

  if (action.name === "pick-intent") {
    const intent = String(action.context?.value ?? "")
    const scenario = SCENARIOS[intent]
    if (scenario) return render(scenario.prose, scenario.build(`${intent}-${sequence}`))
    return render("没认出这个选项，直接说需求也行。", [])
  }

  return render(`收到「${String(action.name ?? "动作")}」。`, [])
}
