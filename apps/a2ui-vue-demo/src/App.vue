<script setup lang="ts">
import { onScopeDispose, ref } from "vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { A2uiSurface, uiSdkCatalog } from "@ui-sdk-a2ui/vue"
import { actionLog, a2ui, errorLog, outboundLog, rendererCapabilities } from "./a2ui"
import { allSurfaces, extraMetric } from "./demo/surfaces"

const agent = createAgent()

const outputTitle = ref("输出")
const output = ref("点右侧按钮：读取 dataModel、导出 agent 快照，或让 agent 自己填写表单。")

const componentCount = uiSdkCatalog.components.size
// catalog 的 functions 映射里还有一个内部 `@index`，对外声明的函数是 14 个。
const functionCount = [...uiSdkCatalog.functions.keys()].filter((name) => !name.startsWith("@")).length

function show(title: string, value: unknown): void {
  outputTitle.value = title
  output.value = JSON.stringify(value, null, 2)
}

/** 宿主视角读 dataModel：提交前检查表单就是这么做的。 */
function readAll(): void {
  const dump: Record<string, unknown> = {}
  for (const surface of allSurfaces) dump[surface.id] = a2ui.store.readData(surface.id, "/")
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
  const surface = allSurfaces.find((item) => item.id === surfaceId)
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

/** 渲染器报给 agent 的能力声明：自定义 catalog 就在这里。 */
function showCapabilities(): void {
  show("renderer capabilities", rendererCapabilities())
}

/** 只清掉 agent 回写的结果，保留输入框里的客户号。 */
function resetCustomer(): void {
  const surface = allSurfaces.find((item) => item.id === "rpc")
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

const stopReset = a2ui.store.subscribeActions((action) => {
  if (action.name === "reset-form") resetForm()
  if (action.name === "reset-customer") resetCustomer()
})
onScopeDispose(stopReset)
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <img class="brand-mark" src="/favicon.svg" alt="" width="36" height="36" />
        <div>
          <h1>A2UI × <code>@ui-sdk/vue</code></h1>
          <p>agent 生成声明式 JSON，页面用自己的 ui-sdk 部件把它画出来。</p>
        </div>
      </div>
      <ul class="badges">
        <li>{{ componentCount }} 组件</li>
        <li>{{ functionCount }} 函数</li>
        <li>A2UI 1.0</li>
      </ul>
    </header>

    <main class="layout">
      <section class="surfaces">
        <article v-for="surface in allSurfaces" :key="surface.id" class="panel">
          <header class="panel-head">
            <div>
              <h2>{{ surface.title }} <code>{{ surface.id }}</code></h2>
              <p>{{ surface.summary }}</p>
            </div>
            <ul class="covers">
              <li v-for="name in surface.covers" :key="name">{{ name }}</li>
            </ul>
          </header>
          <A2uiSurface :surface-id="surface.id" />
        </article>
      </section>

      <aside class="aside">
        <section class="card">
          <h3>这页在验证什么</h3>
          <ul class="checklist">
            <li>渲染器以 <code>dist</code> 分发（与 <code>@ui-sdk/vue</code> 一致），宿主 dev server 不用再排除它、也不用为 <code>validate-color</code> 加 <code>optimizeDeps.include</code>。</li>
            <li>输入写回 dataModel；agent 通过 bridge 操作同一批控件。</li>
            <li>双向 RPC：<code>action.functionCall</code> → <code>callAgentFunction</code> → <code>agentFunctionResponse</code>，下面「出站消息」面板显示的是真正发出去的 wire 信封。</li>
            <li>页面不引入 Tailwind，也不改渲染器内部样式。</li>
          </ul>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>自定义 catalog</h3>
            <button type="button" class="ghost" @click="showCapabilities">导出能力声明</button>
          </header>
          <p class="muted">
            第 5、6 块 surface 用自己的 catalogId：<code>LogisticsBoard</code> / <code>ShipmentTracker</code> /
            <code>PriorityPicker</code> 是宿主自建的业务组件，<code>IconText</code> /
            <code>FormSection</code> / <code>ActionBar</code> 是语义组件（间距写在组件里，不读
            <code>--a2ui-*-gap</code>）。它们经 <code>addCatalog</code> 进入
            <code>supportedCatalogIds</code>，完整文档随 <code>inlineCatalogs</code> 发给 agent ——
            远端模型不需要本地文件，靠这份声明就知道能生成什么。
          </p>
        </section>

        <section class="card">
          <h3>模拟 agent</h3>
          <div class="tools">
            <button type="button" class="tool primary" @click="agentFill">agent 填写表单</button>
            <button type="button" class="tool" @click="addMetric">追加一行指标</button>
            <button type="button" class="tool" @click="readAll">读取 dataModel</button>
            <button type="button" class="tool" @click="snapshot">导出 snapshot</button>
            <button type="button" class="tool" @click="resetForm">重置表单</button>
          </div>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>{{ outputTitle }}</h3>
            <button type="button" class="ghost" @click="output = ''">清空</button>
          </header>
          <pre class="output">{{ output }}</pre>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>动作日志 <span class="count">{{ actionLog.length }}</span></h3>
            <button type="button" class="ghost" @click="actionLog.length = 0">清空</button>
          </header>
          <p v-if="!actionLog.length" class="muted">还没有动作。点「提交订单」、切换标签页或打开弹窗试试。</p>
          <ul v-else class="log">
            <li v-for="(action, index) in actionLog" :key="index">
              <span class="log-name">{{ action.name }}</span>
              <span class="log-meta">{{ action.surfaceId }} · {{ action.sourceComponentId }}</span>
              <code class="log-ctx">{{ JSON.stringify(action.context) }}</code>
            </li>
          </ul>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>出站消息 <span class="count">{{ outboundLog.length }}</span></h3>
            <button type="button" class="ghost" @click="outboundLog.length = 0">清空</button>
          </header>
          <p v-if="!outboundLog.length" class="muted">
            渲染器发给 agent 的协议信封：点「提交订单」发 action，点「查询客户」发 callAgentFunction。
          </p>
          <ul v-else class="log">
            <li v-for="(message, index) in outboundLog" :key="index">
              <span class="log-name">{{ Object.keys(message).filter((key) => key !== "version")[0] }}</span>
              <code class="log-ctx">{{ JSON.stringify(message) }}</code>
            </li>
          </ul>
        </section>

        <section class="card" :class="{ 'card-error': errorLog.length }">
          <h3>错误 <span class="count">{{ errorLog.length }}</span></h3>
          <p v-if="!errorLog.length" class="muted">没有错误。schema 级问题（例如图标名写错）会让整条 createSurface 被拒绝。</p>
          <ul v-else class="log">
            <li v-for="(issue, index) in errorLog" :key="index">
              <span class="log-name">{{ issue.code }}</span>
              <span class="log-meta">{{ issue.surfaceId ?? "-" }}</span>
              <code class="log-ctx">{{ issue.message }}</code>
            </li>
          </ul>
        </section>
      </aside>
    </main>
  </div>
</template>
