import { useEffect, useState, useSyncExternalStore } from "react"
import { createAgent } from "@ui-sdk/react/agent"
import { A2uiSurface, uiSdkCatalog } from "@ui-sdk-a2ui/react"
import { a2ui, clearLog, getLogs, subscribeLogs } from "./a2ui"
import { demoSurfaces, extraMetric } from "./demo/surfaces"

const componentCount = uiSdkCatalog.components.size
// catalog 的 functions 映射里还有一个内部 `@index`，对外声明的函数是 14 个。
const functionCount = [...uiSdkCatalog.functions.keys()].filter((name) => !name.startsWith("@")).length

export function App() {
  const logs = useSyncExternalStore(subscribeLogs, getLogs)
  const [agent] = useState(() => createAgent())
  const [outputTitle, setOutputTitle] = useState("输出")
  const [output, setOutput] = useState(
    "点右侧按钮：读取 dataModel、导出 agent 快照，或让 agent 自己填写表单。",
  )

  function show(title: string, value: unknown): void {
    setOutputTitle(title)
    setOutput(JSON.stringify(value, null, 2))
  }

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
          updateDataModel: { surfaceId: surface.id, path: `/${key}`, value: structuredClone(surface.dataModel[key]) },
        },
      ])
    }
    show("reset-customer", surface.dataModel)
  }

  // 协议里的 Button action 不经过 React 事件树：订阅 store 的 action 流再驱动宿主逻辑。
  useEffect(() => {
    return a2ui.store.subscribeActions((action) => {
      if (action.name === "reset-form") resetForm()
      if (action.name === "reset-customer") resetCustomer()
    })
    // 重置只依赖 store 与静态 demo 数据，挂载一次即可。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img className="brand-mark" src="/favicon.svg" alt="" width={36} height={36} />
          <div>
            <h1>
              A2UI × <code>@ui-sdk/react</code>
            </h1>
            <p>agent 生成声明式 JSON，页面用自己的 ui-sdk 部件把它画出来。</p>
          </div>
        </div>
        <ul className="badges">
          <li>{componentCount} 组件</li>
          <li>{functionCount} 函数</li>
          <li>A2UI 1.0</li>
        </ul>
      </header>

      <main className="layout">
        <section className="surfaces">
          {demoSurfaces.map((surface) => (
            <article key={surface.id} className="panel">
              <header className="panel-head">
                <div>
                  <h2>
                    {surface.title} <code>{surface.id}</code>
                  </h2>
                  <p>{surface.summary}</p>
                </div>
                <ul className="covers">
                  {surface.covers.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </header>
              <A2uiSurface surfaceId={surface.id} />
            </article>
          ))}
        </section>

        <aside className="aside">
          <section className="card">
            <h3>这页在验证什么</h3>
            <ul className="checklist">
              <li>
                渲染器以 <code>dist</code> 分发（与 <code>@ui-sdk/react</code> 一致），宿主 dev server
                不用再排除它、也不用为 <code>validate-color</code> 加 <code>optimizeDeps.include</code>。
              </li>
              <li>输入写回 dataModel；agent 通过 bridge 操作同一批控件。</li>
              <li>
                双向 RPC：<code>action.functionCall</code> → <code>callAgentFunction</code> →{" "}
                <code>agentFunctionResponse</code>，下面「出站消息」面板显示的是真正发出去的 wire 信封。
              </li>
              <li>页面不引入 Tailwind，也不改渲染器内部样式。</li>
            </ul>
          </section>

          <section className="card">
            <h3>模拟 agent</h3>
            <div className="tools">
              <button type="button" className="tool primary" onClick={agentFill}>
                agent 填写表单
              </button>
              <button type="button" className="tool" onClick={addMetric}>
                追加一行指标
              </button>
              <button type="button" className="tool" onClick={readAll}>
                读取 dataModel
              </button>
              <button type="button" className="tool" onClick={snapshot}>
                导出 snapshot
              </button>
              <button type="button" className="tool" onClick={resetForm}>
                重置表单
              </button>
            </div>
          </section>

          <section className="card">
            <header className="card-head">
              <h3>{outputTitle}</h3>
              <button type="button" className="ghost" onClick={() => setOutput("")}>
                清空
              </button>
            </header>
            <pre className="output">{output}</pre>
          </section>

          <section className="card">
            <header className="card-head">
              <h3>
                动作日志 <span className="count">{logs.actionLog.length}</span>
              </h3>
              <button type="button" className="ghost" onClick={() => clearLog("actionLog")}>
                清空
              </button>
            </header>
            {logs.actionLog.length === 0 ? (
              <p className="muted">还没有动作。点「提交订单」、切换标签页或打开弹窗试试。</p>
            ) : (
              <ul className="log">
                {logs.actionLog.map((action, index) => (
                  <li key={index}>
                    <span className="log-name">{action.name}</span>
                    <span className="log-meta">
                      {action.surfaceId} · {action.sourceComponentId}
                    </span>
                    <code className="log-ctx">{JSON.stringify(action.context)}</code>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <header className="card-head">
              <h3>
                出站消息 <span className="count">{logs.outboundLog.length}</span>
              </h3>
              <button type="button" className="ghost" onClick={() => clearLog("outboundLog")}>
                清空
              </button>
            </header>
            {logs.outboundLog.length === 0 ? (
              <p className="muted">
                渲染器发给 agent 的协议信封：点「提交订单」发 action，点「查询客户」发 callAgentFunction。
              </p>
            ) : (
              <ul className="log">
                {logs.outboundLog.map((message, index) => (
                  <li key={index}>
                    <span className="log-name">
                      {Object.keys(message).filter((key) => key !== "version")[0]}
                    </span>
                    <code className="log-ctx">{JSON.stringify(message)}</code>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={logs.errorLog.length ? "card card-error" : "card"}>
            <h3>
              错误 <span className="count">{logs.errorLog.length}</span>
            </h3>
            {logs.errorLog.length === 0 ? (
              <p className="muted">
                没有错误。schema 级问题（例如图标名写错）会让整条 createSurface 被拒绝。
              </p>
            ) : (
              <ul className="log">
                {logs.errorLog.map((issue, index) => (
                  <li key={index}>
                    <span className="log-name">{issue.code}</span>
                    <span className="log-meta">{issue.surfaceId ?? "-"}</span>
                    <code className="log-ctx">{issue.message}</code>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </main>
    </div>
  )
}
