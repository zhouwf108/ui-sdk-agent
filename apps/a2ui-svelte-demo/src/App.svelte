<script lang="ts">
  import { createAgent } from "@ui-sdk/svelte/agent"
  import { A2uiProvider, A2uiSurface, uiSdkCatalog } from "@ui-sdk-a2ui/svelte"
  import { a2ui, clearLog, logs } from "./a2ui.svelte"
  import { demoSurfaces, extraMetric } from "./demo/surfaces"

  const componentCount = uiSdkCatalog.components.size
  // catalog 的 functions 映射里还有一个内部 `@index`，对外声明的函数是 14 个。
  const functionCount = [...uiSdkCatalog.functions.keys()].filter((name) => !name.startsWith("@")).length

  const agent = createAgent()

  let outputTitle = $state("输出")
  let output = $state("点右侧按钮：读取 dataModel、导出 agent 快照，或让 agent 自己填写表单。")

  function show(title: string, value: unknown): void {
    outputTitle = title
    output = JSON.stringify(value, null, 2)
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

  // 协议里的 Button action 不经过 Svelte 事件树：订阅 store 的 action 流再驱动宿主逻辑。
  // `$effect` 返回的函数就是清理函数，组件销毁时自动退订。
  $effect(() =>
    a2ui.store.subscribeActions((action) => {
      if (action.name === "reset-form") resetForm()
      if (action.name === "reset-customer") resetCustomer()
    }),
  )
</script>

<A2uiProvider store={a2ui.store} registry={a2ui.registry}>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <img class="brand-mark" src="/favicon.svg" alt="" width="36" height="36" />
        <div>
          <h1>
            A2UI × <code>@ui-sdk/svelte</code>
          </h1>
          <p>agent 生成声明式 JSON，页面用自己的 ui-sdk 部件把它画出来。</p>
        </div>
      </div>
      <ul class="badges">
        <li>{componentCount} 组件</li>
        <li>{functionCount} 函数</li>
        <li>A2UI 1.0</li>
      </ul>
    </header>

    <main class="layout">
      <section class="surfaces">
        {#each demoSurfaces as surface (surface.id)}
          <article class="panel">
            <header class="panel-head">
              <div>
                <h2>
                  {surface.title} <code>{surface.id}</code>
                </h2>
                <p>{surface.summary}</p>
              </div>
              <ul class="covers">
                {#each surface.covers as name (name)}
                  <li>{name}</li>
                {/each}
              </ul>
            </header>
            <A2uiSurface surfaceId={surface.id} />
          </article>
        {/each}
      </section>

      <aside class="aside">
        <section class="card">
          <h3>这页在验证什么</h3>
          <ul class="checklist">
            <li>
              渲染器以 <code>dist</code> 分发（与 <code>@ui-sdk/svelte</code> 一致），<code>dist</code> 里的
              <code>.svelte</code> 由 <code>@sveltejs/vite-plugin-svelte</code> 直接编译，宿主 dev server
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

        <section class="card">
          <h3>模拟 agent</h3>
          <div class="tools">
            <button type="button" class="tool primary" onclick={agentFill}>agent 填写表单</button>
            <button type="button" class="tool" onclick={addMetric}>追加一行指标</button>
            <button type="button" class="tool" onclick={readAll}>读取 dataModel</button>
            <button type="button" class="tool" onclick={snapshot}>导出 snapshot</button>
            <button type="button" class="tool" onclick={resetForm}>重置表单</button>
          </div>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>{outputTitle}</h3>
            <button type="button" class="ghost" onclick={() => (output = "")}>清空</button>
          </header>
          <pre class="output">{output}</pre>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>
              动作日志 <span class="count">{logs.actionLog.length}</span>
            </h3>
            <button type="button" class="ghost" onclick={() => clearLog("actionLog")}>清空</button>
          </header>
          {#if logs.actionLog.length === 0}
            <p class="muted">还没有动作。点「提交订单」、切换标签页或打开弹窗试试。</p>
          {:else}
            <ul class="log">
              {#each logs.actionLog as action, index (index)}
                <li>
                  <span class="log-name">{action.name}</span>
                  <span class="log-meta">{action.surfaceId} · {action.sourceComponentId}</span>
                  <code class="log-ctx">{JSON.stringify(action.context)}</code>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="card">
          <header class="card-head">
            <h3>
              出站消息 <span class="count">{logs.outboundLog.length}</span>
            </h3>
            <button type="button" class="ghost" onclick={() => clearLog("outboundLog")}>清空</button>
          </header>
          {#if logs.outboundLog.length === 0}
            <p class="muted">
              渲染器发给 agent 的协议信封：点「提交订单」发 action，点「查询客户」发 callAgentFunction。
            </p>
          {:else}
            <ul class="log">
              {#each logs.outboundLog as message, index (index)}
                <li>
                  <span class="log-name">{Object.keys(message).filter((key) => key !== "version")[0]}</span>
                  <code class="log-ctx">{JSON.stringify(message)}</code>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class={logs.errorLog.length ? "card card-error" : "card"}>
          <h3>错误 <span class="count">{logs.errorLog.length}</span></h3>
          {#if logs.errorLog.length === 0}
            <p class="muted">没有错误。schema 级问题（例如图标名写错）会让整条 createSurface 被拒绝。</p>
          {:else}
            <ul class="log">
              {#each logs.errorLog as issue, index (index)}
                <li>
                  <span class="log-name">{issue.code}</span>
                  <span class="log-meta">{issue.surfaceId ?? "-"}</span>
                  <code class="log-ctx">{issue.message}</code>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      </aside>
    </main>
  </div>
</A2uiProvider>
