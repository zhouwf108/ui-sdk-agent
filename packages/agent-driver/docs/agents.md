# 让 agent 操作页面

面向把 driver 接进自己站点的人。目标只有一个：**agent 做事时，人看得见、管得住；危险动作必须人点头。**

读完这一篇应当能做到：页面接上驱动、外层 agent 通过桥或 MCP 操作它、视觉提示不掉线、确认框不被绕过。入口索引见 [`llms.txt`](./llms.txt)，API 细节见 [`../README.md`](../README.md)，线协议见 [`./protocol.md`](./protocol.md)。

## 职责只有三层

| 层 | 谁负责 | 放什么 |
| --- | --- | --- |
| 页面 | 前端（本项目 `apps/web/src/agent/`） | driver、视觉层、确认 UI、桥客户端 |
| 宿主后端 | 业务后端 | 监听、选页、鉴权、会话、超时；Node 只是示例实现 |
| 模型客户端 | agent 宿主（IDE、MCP 客户端） | 调 `page_*` 工具，决定下一步 |

包只覆盖第一层和协议语义；后两层照 `protocol.md` 实现，换语言不影响页面侧代码。

## 页面侧接线

```ts
import { createDriver, createHumanScope } from "@ui-sdk-agent/driver"
import { createConfirmBroker } from "@ui-sdk-agent/driver/confirm"
import { createAffordances } from "@ui-sdk-agent/driver/affordances"
import { createHighlight } from "@ui-sdk-agent/driver/highlight"
import { attachBridge } from "@ui-sdk-agent/driver/bridge"
import { elementOf } from "@ui-sdk/vue/observe"   // ref → 元素只有宿主知道

const humanScope = createHumanScope()             // 本人操作的路径免确认
const confirm = createConfirmBroker()
const highlight = createHighlight({ resolve: (target) => elementOf(target.ref) })
const frames = createAffordances()

const driver = createDriver({
  policy: (step) => (step.confirm && !humanScope.active ? "confirm" : "allow"),
  presence: () => confirm.ready && document.visibilityState !== "hidden",
  allow: async (step) => {
    await highlight.mark(step)                     // 先亮后改
    return true
  },
  confirm: (request) => confirm.ask(request, request.signal),
})

highlight.follow(driver.agent)                     // 变更落地时淡出
frames.follow(driver)                              // 跟着 busy / waiting 亮灭
attachBridge(driver, {
  url: "ws://127.0.0.1:5174/__agent",
  announce: () => ({ url: location.href, title: document.title }),   // SPA 换路由后再报一次
})
```

三条容易漏的：`presence` 决定「没人在看时快速失败」还是白等 5 分钟；`confirm` 不要用 `window.confirm`（阻塞整个线程，动画、订阅、心跳全停）；`announce` 不接则在多标签场景会选中错误的页面。

## 视觉层：让人看见 agent 在做什么

- **整屏轮廓**（`affordances`）：`busy` 呼吸、`waiting` 换色，任务有 label 时角标显示「agent：{label}」。默认 1500ms 最短点亮、1000ms 无事收灯，避免闪烁。
- **逐组件高亮**（`highlight`）：`mark()` 等一帧 + 180ms 再返回，保证人先看到亮、再看到变；`follow()` 在变更落地时淡出；3s 没等到变更是兜底寿命。
- **弹层遮挡**：原生 `<dialog>.showModal()` 会盖住一切，视觉层监听 `toggle` / `beforetoggle` 把自己抬回 top layer（`watchTopLayer` 默认开）。第三方弹层没有事件可听时手动 `raise()`。
- **无障碍**：两层都是 `pointer-events: none` + `aria-hidden`，不抢点击、不进可访问树、不出现在 `snapshot` 里；`prefers-reduced-motion` 下改为常亮，靠角标文字传达状态。

## 确认：只有人能回答

`createConfirmBroker` 是单飞队列：同一时间最多一个问题，宿主用 `subscribe` 渲染自己的框，用 `answer(ok)` 回。`ready` 默认 **false**（fail closed）——确认框挂载之前，`ask` 立即返回 `false`，不会让人等一个没人能回答的问题。宿主卸载时，在等的问题按「拒绝」收尾。

结果映射：`false` → `refused`（人拒绝，**不要重试同一步**）；超时 → `timeout`；`presence` 为假 → `needs-person`（换人工，不弹框）；`policy` 返回 `deny` → `denied`。

## 任务：把多轮 act 标成同一件事

`page_task {op:"begin", label}` 只在页面上点亮一个标签，不做规划、不记进度。它解决的是「换页、开弹窗、等人确认」期间呼吸轮廓反复熄灭的问题：`begin` 到 `end` 之间，多次 `page_act` 都算同一件事。

- 跨页面或需要确认的流程，动手前 `begin`，全部做完 `end`；
- 忘了 `end` 也不会一直亮：120 秒无动作自动收；
- 没开任务时，30 秒内第二次 `act` 会在结果里带 `hint`，提醒模型该开任务。

## 给宿主 agent 的一段话

把下面这段放进系统提示或工具的 `instructions`，比在文档里写十行有效——模型通常只完整读这一处：

```text
操作本页面：动手前先 page_snapshot 拿到 ref；每一步 act 之后核对返回的 changes。
一次请求里要换页、开弹窗、填表或等确认时，先 page_task begin 并给一句人话 label，全部做完 end。
带 data-agent-confirm 的步骤会停下来等人；被拒绝（refused）不要重试同一步，先问人。
等弹窗、回填、列表刷新用 page_wait，不要连续 snapshot 或 sleep。
```

## 验收清单

接完之后按这几条过一遍：

1. 弹窗打开时轮廓仍然可见（没被遮罩盖住），关闭后恢复；
2. 需要确认的步骤停下来换色，人在框里点「拒绝」后，页面**没有**任何写入；
3. 一次跨页流程只在开头亮一次、结尾灭，中途不闪；
4. 标签页切到后台时，需要确认的步骤快速返回 `needs-person`，不挂 5 分钟；
5. 系统开启「减少动态效果」后，仍有角标文字说明当前在做什么；
6. 空闲两分钟后，页面不残留「agent 正在操作」。

可选：如果目标浏览器支持 WebMCP（`document.modelContext`），`registerWebMcpTools(agent)` 能把同样的三个方法交给浏览器内置 agent，策略、确认、任务与桥 / MCP 完全一致；不支持时是空操作。
