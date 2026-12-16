<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { health, healthError, loadHealth, models, selectedModel } from "./app/model"
import { traceStart } from "./app/trace"
import TracePanel from "./app/TracePanel.vue"
import ChatView from "./scenarios/a2ui-chat/ChatView.vue"
import { chatCatalog } from "./scenarios/a2ui-chat/a2ui"
import { busy, conversationId, issues, rendererCapabilities, resetConversation } from "./scenarios/a2ui-chat/chat"

/**
 * 外壳：导航 + 模型条 + 右侧检查器。
 *
 * 现在只有 A2UI 一个场景；driver 那一格是留位（下一轮接 `@ui-sdk-agent/driver`）。
 * 结构先立起来，加场景才不用改外壳。
 */
const scenario = ref<"a2ui-chat">("a2ui-chat")
const caps = ref<{ bytes: number; skipped: string[]; catalogs: string[] } | null>(null)

/** 自建 catalog 里的组件名：`A2uiDefinedCatalog` 只给 id / toJson / toCatalog，从文档里读。 */
const customComponents = Object.keys(
  (chatCatalog.toJson().components ?? {}) as Record<string, unknown>,
)

const modelLabel = computed(() => {
  if (!health.value) return healthError.value ? "服务未连接" : "连接中…"
  return health.value.model.kind === "scripted" ? "脚本模型（未配 key）" : health.value.model.kind
})

function inspectCapabilities(): void {
  const result = rendererCapabilities()
  const versioned = (result.payload["1.0"] ?? {}) as { supportedCatalogIds?: string[] }
  const info = {
    bytes: result.bytes,
    skipped: result.skipped,
    catalogs: versioned.supportedCatalogIds ?? [],
  }
  caps.value = info
  traceStart("capability", "rendererCapabilities", `${info.bytes} 字节 · 跳过 ${info.skipped.length} 份内联`, info)
}

function reset(): void {
  resetConversation()
  caps.value = null
}

onMounted(() => {
  void loadHealth()
})
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="mark">A2UI</span>
        <div>
          <h1>agent playground</h1>
          <p>模型在对话里生成界面，页面用自己的组件渲染，操作再回到 agent</p>
        </div>
      </div>

      <div class="controls">
        <label class="model">
          <span>{{ modelLabel }}</span>
          <select v-model="selectedModel" :disabled="busy || models.length <= 1">
            <option v-for="name in models" :key="name" :value="name">{{ name }}</option>
          </select>
        </label>
        <button type="button" class="ghost" :disabled="busy" @click="reset">新对话</button>
      </div>
    </header>

    <main class="layout">
      <nav class="rail">
        <p class="rail-title">场景</p>
        <button type="button" class="rail-item" :data-active="scenario === 'a2ui-chat'" @click="scenario = 'a2ui-chat'">
          <strong>A2UI 对话</strong>
          <span>生成式界面 · 双向 RPC</span>
        </button>
        <button type="button" class="rail-item" disabled title="下一轮接 @ui-sdk-agent/driver">
          <strong>Driver 桥接</strong>
          <span>待接入</span>
        </button>

        <p class="rail-title">会话</p>
        <p class="rail-note">{{ conversationId.slice(0, 8) }}…</p>
      </nav>

      <ChatView v-if="scenario === 'a2ui-chat'" class="stage" />

      <aside class="inspector">
        <section class="card">
          <h3>这次在验什么</h3>
          <ul class="checklist">
            <li>提示词由 <code>@a2ui/agent</code> 从 catalog schema 生成，不是我们写死的模板。</li>
            <li>模型输出 <code>&lt;a2ui-json&gt;</code> 块，逐条消息校验后才发给浏览器。</li>
            <li>点按钮 / 填表单会把 action 发回服务端，模型用 <code>updateDataModel</code> 原地改。</li>
            <li>界面能原地更新的前提：服务端每个会话持有一份 <code>RendererState</code>。</li>
          </ul>
        </section>

        <section class="card">
          <header class="card-head">
            <h3>能力声明</h3>
            <button type="button" class="ghost" @click="inspectCapabilities">导出</button>
          </header>
          <p v-if="!caps" class="muted">
            发给 agent 的那一份声明。<code>inlineCatalogs</code> 只带自建 catalog —— basic 的 40KB 由
            agent 自带，重发是白烧 token。
          </p>
          <div v-else class="caps">
            <p>
              <strong>{{ caps.bytes }}</strong> 字节 · 内联
              {{ caps.catalogs.length - caps.skipped.length }} 份 · 跳过 {{ caps.skipped.length }} 份
            </p>
            <ul>
              <li v-for="id in caps.catalogs" :key="id"><code>{{ id }}</code></li>
            </ul>
          </div>
        </section>

        <section class="card">
          <h3>自建 catalog</h3>
          <p class="muted"><code>{{ chatCatalog.id }}</code></p>
          <p class="muted">
            {{ customComponents.join(" / ") }} —— 这两个组件不在 A2UI 协议里，模型能生成它们，
            靠的就是上面那份内联文档。
          </p>
        </section>

        <section class="card">
          <TracePanel />
        </section>

        <section v-if="issues.length" class="card error">
          <h3>渲染错误 <span class="count">{{ issues.length }}</span></h3>
          <ul class="issues">
            <li v-for="(issue, index) in issues" :key="index">
              <code>{{ issue.code }}</code>
              <span>{{ issue.message }}</span>
            </li>
          </ul>
        </section>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.shell {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100vh;
  background: #f6f7f9;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 24px;
  background: #fff;
  border-bottom: 1px solid #eef0f3;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.mark {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, #4f46e5, #6366f1);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.brand h1 {
  margin: 0;
  font-size: 15px;
  letter-spacing: -0.01em;
}

.brand p {
  margin: 2px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.model {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #6b7280;
}

select {
  padding: 6px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  font: inherit;
  font-size: 12px;
  color: #111827;
}

.ghost {
  padding: 6px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  font-size: 12px;
  color: #374151;
  cursor: pointer;
}

.ghost:disabled {
  color: #c7cbd1;
  cursor: not-allowed;
}

.layout {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr) 330px;
  min-height: 0;
}

.rail {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px 12px;
  background: #fbfbfd;
  border-right: 1px solid #eef0f3;
}

.rail-title {
  margin: 10px 6px 2px;
  font-size: 11px;
  color: #9ca3af;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.rail-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: none;
  text-align: left;
  cursor: pointer;
}

.rail-item strong {
  font-size: 13px;
  color: #111827;
  font-weight: 600;
}

.rail-item span {
  font-size: 11px;
  color: #9ca3af;
}

.rail-item[data-active="true"] {
  background: #eef2ff;
  border-color: #dfe4ff;
}

.rail-item:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.rail-note {
  margin: 0 6px;
  font-size: 11px;
  color: #9ca3af;
  font-variant-numeric: tabular-nums;
}

.stage {
  min-width: 0;
  background: #fff;
  border-right: 1px solid #eef0f3;
}

.inspector {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  overflow-y: auto;
}

.card {
  background: #fff;
  border: 1px solid #eef0f3;
  border-radius: 10px;
  padding: 12px 14px;
}

.card h3 {
  margin: 0 0 8px;
  font-size: 13px;
  color: #374151;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.card-head h3 {
  margin: 0;
}

.checklist {
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  line-height: 1.7;
  color: #4b5563;
}

.muted {
  margin: 0 0 6px;
  font-size: 12px;
  line-height: 1.6;
  color: #6b7280;
}

.caps p {
  margin: 0 0 6px;
  font-size: 12px;
  color: #374151;
}

.caps ul {
  margin: 0;
  padding-left: 14px;
  font-size: 11px;
  line-height: 1.7;
  color: #6b7280;
}

code {
  font-size: 11px;
  color: #4338ca;
  background: #eef2ff;
  border-radius: 4px;
  padding: 1px 4px;
}

.count {
  color: #9ca3af;
  font-weight: 400;
}

.card.error {
  border-color: #fecaca;
  background: #fef2f2;
}

.issues {
  margin: 0;
  padding-left: 14px;
  font-size: 12px;
  line-height: 1.7;
  color: #b91c1c;
}

@media (max-width: 1180px) {
  .layout {
    grid-template-columns: minmax(0, 1fr) 300px;
  }

  .rail {
    display: none;
  }
}
</style>
