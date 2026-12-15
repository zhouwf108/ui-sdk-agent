import { createAgent } from "@ui-sdk/web/agent"
import { UI_SDK_CATALOG_ID, uiSdkCatalog } from "@ui-sdk-a2ui/web"
import { a2ui, clearLog, getLogs, subscribeLogs } from "./a2ui"
import { demoSurfaces, extraMetric } from "./demo/surfaces"

/** 命令式建页：没有框架、没有虚拟 DOM，只有 `document.createElement`。 */
type Child = Node | string | null | undefined | false

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: readonly Child[] = [],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value)
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    element.append(typeof child === "string" ? document.createTextNode(child) : child)
  }
  return element
}

const componentCount = uiSdkCatalog.components.size
// catalog 的 functions 映射里还有一个内部 `@index`，对外声明的函数是 14 个。
const functionCount = [...uiSdkCatalog.functions.keys()].filter((name) => !name.startsWith("@")).length

/**
 * 把整个 demo 页挂到 `root`，返回真正会清理 surface / 订阅的卸载函数。
 *
 * 页面只建一次；动作、出站、错误三块日志按 store 的发布重建自己的列表，
 * 不会连带重建 surface —— 渲染器自己负责那部分的局部更新。
 */
export function mountApp(root: HTMLElement): () => void {
  const agent = createAgent()
  const unmounts: (() => void)[] = []
  const surfacePanels = new Map<string, HTMLElement>()

  const outputTitle = h("h3", {}, ["输出"])
  const output = h("pre", { class: "output" }, [
    "点右侧按钮：读取 dataModel、导出 agent 快照，或让 agent 自己填写表单。",
  ])
  const actionCount = h("span", { class: "count" })
  const actionList = h("ul", { class: "log" })
  const actionEmpty = h("p", { class: "muted" }, [
    "还没有动作。点「提交订单」、切换标签页或打开弹窗试试。",
  ])
  const outboundCount = h("span", { class: "count" })
  const outboundList = h("ul", { class: "log" })
  const outboundEmpty = h("p", { class: "muted" }, [
    "渲染器发给 agent 的协议信封：点「提交订单」发 action，点「查询客户」发 callAgentFunction。",
  ])
  const errorCount = h("span", { class: "count" })
  const errorList = h("ul", { class: "log" })
  const errorEmpty = h("p", { class: "muted" }, [
    "没有错误。schema 级问题（例如图标名写错）会让整条 createSurface 被拒绝。",
  ])
  const errorCard = h("section", { class: "card" })

  function show(title: string, value: unknown): void {
    outputTitle.textContent = title
    output.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2)
  }

  /* ── 模拟 agent 的按钮 ────────────────────────────────────────────── */

  /** 宿主视角读 dataModel：提交前检查表单就是这么做的。 */
  function readAll(): void {
    const dump: Record<string, unknown> = {}
    for (const surface of demoSurfaces) dump[surface.id] = a2ui.store.readData(surface.id, "/")
    show("dataModel", dump)
  }

  /** 同一个界面在 agent bridge 里长什么样。 */
  async function snapshot(): Promise<void> {
    show("agent.snapshot()", await agent.snapshot())
  }

  /**
   * 让 agent 自己改控件。
   *
   * 走的是 ui-sdk 的 agent bridge：`ref` 用可访问名匹配，最终经部件的 API 写入，
   * 再落到 A2UI 的 dataModel 上 —— 与人工输入走同一条路。
   */
  async function agentFill(): Promise<void> {
    const result = await agent.act({
      steps: [
        { ref: "收件人", action: "setValue", args: ["agent 小助"] },
        { ref: "邮箱", action: "setValue", args: ["agent@example.com"] },
        { ref: "取货码", action: "setValue", args: ["123456"] },
        { ref: "我已阅读并同意配送条款", action: "setChecked", args: [true] },
      ],
    })
    show("agent.act()", result)
  }

  /** 演示 updateDataModel 驱动界面：List 模板会按新数组重排。 */
  function addMetric(): void {
    const current = a2ui.store.readData("metrics", "/metrics")
    const next = Array.isArray(current) ? [...current, extraMetric] : [extraMetric]
    a2ui.process([
      { version: "1.0", updateDataModel: { surfaceId: "metrics", path: "/metrics", value: next } },
    ])
    show("updateDataModel /metrics", next)
  }

  /**
   * 双向 RPC 的另一半：agent 让 renderer 在本地执行一个函数。
   *
   * `formatString` 在 catalog 里有本地实现，回执照样走 `onOutbound` 的
   * `rendererFunctionResponse` —— 与 `callAgentFunction` 是同一条协议通道。
   */
  async function callRendererFunction(): Promise<void> {
    const functionCallId = `local-${Date.now()}`
    await a2ui.processAsync({
      version: "1.0",
      callRendererFunction: {
        surfaceId: "metrics",
        functionCallId,
        callFunction: {
          "@call": "formatAmount",
          catalogId: UI_SDK_CATALOG_ID,
          args: { value: 12800, decimals: 0 },
        },
      },
    })
    show("rendererFunctionResponse", { functionCallId, 说明: "回执已从 onOutbound 发出，见右侧「出站消息」" })
  }

  /** 重置回初始 dataModel（逐字段写回，顺便验证受控值能被外部覆盖）。 */
  function resetSurface(surfaceId: string, title: string): void {
    const surface = demoSurfaces.find((item) => item.id === surfaceId)
    if (!surface) return
    a2ui.process(
      Object.entries(surface.dataModel).map(([key, value]) => ({
        version: "1.0",
        updateDataModel: { surfaceId: surface.id, path: `/${key}`, value: structuredClone(value) },
      })),
    )
    show(title, surface.dataModel)
  }

  function resetForm(): void {
    resetSurface("checkout", "reset")
  }

  /** 只清掉 agent 回写的结果，保留输入框里的客户号。 */
  function resetCustomer(): void {
    const surface = demoSurfaces.find((item) => item.id === "rpc")
    if (!surface) return
    for (const key of ["customerName", "customerTier"]) {
      a2ui.process([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: surface.id,
            path: `/${key}`,
            value: structuredClone(surface.dataModel[key]),
          },
        },
      ])
    }
    show("reset-customer", surface.dataModel)
  }

  function toolButton(label: string, onClick: () => void, primary = false): HTMLButtonElement {
    const button = h("button", { type: "button", class: primary ? "tool primary" : "tool" }, [label])
    button.addEventListener("click", onClick)
    return button
  }

  /* ── surface 切换 ──────────────────────────────────────────────────── */

  const switchBar = h("nav", { class: "surface-switch", "aria-label": "选择 surface" })
  const switchButtons: HTMLButtonElement[] = []

  function showSurfaces(surfaceId: string | null): void {
    for (const [id, panel] of surfacePanels) panel.hidden = surfaceId !== null && surfaceId !== id
    for (const button of switchButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.surface === (surfaceId ?? "all")))
    }
  }

  function addSwitch(label: string, surfaceId: string | null): void {
    const button = h("button", { type: "button", class: "ghost", "data-surface": surfaceId ?? "all" }, [label])
    button.setAttribute("aria-pressed", "false")
    button.addEventListener("click", () => showSurfaces(surfaceId))
    switchBar.append(button)
    switchButtons.push(button)
  }

  addSwitch("全部", null)
  for (const surface of demoSurfaces) addSwitch(surface.title, surface.id)

  /* ── 四块 surface ──────────────────────────────────────────────────── */

  const surfaces = h("section", { class: "surfaces" })
  surfaces.append(switchBar)

  for (const surface of demoSurfaces) {
    const body = h("div", { "data-surface-body": "" })
    const panel = h("article", { class: "panel", "data-surface-panel": surface.id }, [
      h("header", { class: "panel-head" }, [
        h("div", {}, [
          h("h2", {}, [surface.title, " ", h("code", {}, [surface.id])]),
          h("p", {}, [surface.summary]),
        ]),
        h("ul", { class: "covers" }, surface.covers.map((name) => h("li", {}, [name]))),
      ]),
      body,
    ])
    surfaces.append(panel)
    surfacePanels.set(surface.id, panel)
    unmounts.push(a2ui.mount(surface.id, body))
  }

  /* ── 侧栏 ──────────────────────────────────────────────────────────── */

  const aside = h("aside", { class: "aside" })

  aside.append(
    h("section", { class: "card" }, [
      h("h3", {}, ["这页在验证什么"]),
      h("ul", { class: "checklist" }, [
        h("li", {}, [
          "没有框架运行时：只有 DOM 与 ",
          h("code", {}, ["@ui-sdk/web"]),
          " 的自定义元素，渲染器以 ",
          h("code", {}, ["dist"]),
          " 分发。",
        ]),
        h("li", {}, ["输入写回 dataModel；agent 通过 bridge 操作同一批控件。"]),
        h("li", {}, [
          "双向 RPC：",
          h("code", {}, ["action.functionCall"]),
          " → ",
          h("code", {}, ["callAgentFunction"]),
          " → ",
          h("code", {}, ["agentFunctionResponse"]),
          "；反过来也可以让 renderer 执行本地函数。",
        ]),
        h("li", {}, ["页面不引入 Tailwind，也不改渲染器内部样式。"]),
      ]),
    ]),
  )

  aside.append(
    h("section", { class: "card" }, [
      h("h3", {}, ["模拟 agent"]),
      h("div", { class: "tools" }, [
        toolButton("agent 填写表单", agentFill, true),
        toolButton("追加一行指标", addMetric),
        toolButton("读取 dataModel", readAll),
        toolButton("导出 snapshot", snapshot),
        toolButton("调用 renderer 函数", callRendererFunction),
        toolButton("重置表单", resetForm),
      ]),
    ]),
  )

  const clearOutput = h("button", { type: "button", class: "ghost" }, ["清空"])
  clearOutput.addEventListener("click", () => {
    output.textContent = ""
  })
  aside.append(
    h("section", { class: "card" }, [h("header", { class: "card-head" }, [outputTitle, clearOutput]), output]),
  )

  const clearActions = h("button", { type: "button", class: "ghost" }, ["清空"])
  clearActions.addEventListener("click", () => clearLog("actionLog"))
  aside.append(
    h("section", { class: "card" }, [
      h("header", { class: "card-head" }, [h("h3", {}, ["动作日志 ", actionCount]), clearActions]),
      actionEmpty,
      actionList,
    ]),
  )

  const clearOutbound = h("button", { type: "button", class: "ghost" }, ["清空"])
  clearOutbound.addEventListener("click", () => clearLog("outboundLog"))
  aside.append(
    h("section", { class: "card" }, [
      h("header", { class: "card-head" }, [h("h3", {}, ["出站消息 ", outboundCount]), clearOutbound]),
      outboundEmpty,
      outboundList,
    ]),
  )

  errorCard.append(
    h("header", { class: "card-head" }, [h("h3", {}, ["错误 ", errorCount])]),
    errorEmpty,
    errorList,
  )
  aside.append(errorCard)

  /* ── 日志渲染 ──────────────────────────────────────────────────────── */

  function renderActionLog(): void {
    const log = getLogs().actionLog
    actionCount.textContent = String(log.length)
    actionEmpty.hidden = log.length > 0
    actionList.hidden = log.length === 0
    actionList.replaceChildren(
      ...log.map((action) =>
        h("li", {}, [
          h("span", { class: "log-name" }, [action.name]),
          h("span", { class: "log-meta" }, [`${action.surfaceId} · ${action.sourceComponentId}`]),
          h("code", { class: "log-ctx" }, [JSON.stringify(action.context)]),
        ]),
      ),
    )
  }

  function renderOutboundLog(): void {
    const log = getLogs().outboundLog
    outboundCount.textContent = String(log.length)
    outboundEmpty.hidden = log.length > 0
    outboundList.hidden = log.length === 0
    outboundList.replaceChildren(
      ...log.map((message) =>
        h("li", {}, [
          h("span", { class: "log-name" }, [Object.keys(message).filter((key) => key !== "version")[0] ?? "?"]),
          h("code", { class: "log-ctx" }, [JSON.stringify(message)]),
        ]),
      ),
    )
  }

  function renderErrorLog(): void {
    const log = getLogs().errorLog
    errorCount.textContent = String(log.length)
    errorCard.classList.toggle("card-error", log.length > 0)
    errorEmpty.hidden = log.length > 0
    errorList.hidden = log.length === 0
    errorList.replaceChildren(
      ...log.map((issue) =>
        h("li", {}, [
          h("span", { class: "log-name" }, [issue.code]),
          h("span", { class: "log-meta" }, [issue.surfaceId ?? "-"]),
          h("code", { class: "log-ctx" }, [issue.message]),
        ]),
      ),
    )
  }

  function renderLogs(): void {
    renderActionLog()
    renderOutboundLog()
    renderErrorLog()
  }

  renderLogs()
  showSurfaces(null)

  /* ── 组装 ──────────────────────────────────────────────────────────── */

  root.append(
    h("div", { class: "app" }, [
      h("header", { class: "topbar" }, [
        h("div", { class: "brand" }, [
          h("img", { class: "brand-mark", src: "/favicon.svg", alt: "", width: "36", height: "36" }),
          h("div", {}, [
            h("h1", {}, ["A2UI × ", h("code", {}, ["@ui-sdk/web"])]),
            h("p", {}, ["agent 生成声明式 JSON，页面用自己的 ui-sdk 自定义元素把它画出来。"]),
          ]),
        ]),
        h("ul", { class: "badges" }, [
          h("li", {}, [`${componentCount} 组件`]),
          h("li", {}, [`${functionCount} 函数`]),
          h("li", {}, ["A2UI 1.0"]),
          h("li", {}, ["无框架运行时"]),
        ]),
      ]),
      h("main", { class: "layout" }, [surfaces, aside]),
    ]),
  )

  const stopLogs = subscribeLogs(renderLogs)
  // 协议里的 Button action 不经过框架事件树：订阅 store 的 action 流再驱动宿主逻辑。
  const stopActions = a2ui.store.subscribeActions((action) => {
    if (action.name === "reset-form") resetForm()
    if (action.name === "reset-customer") resetCustomer()
  })

  return () => {
    stopLogs()
    stopActions()
    for (const unmount of unmounts.splice(0)) unmount()
    root.replaceChildren()
  }
}
