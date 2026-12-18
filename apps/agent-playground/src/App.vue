<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { Button } from "@ui-sdk/vue/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/vue/select"
import { health, healthError, loadHealth, models, selectedModel } from "./app/model"
import { traceStart } from "./app/trace"
import TracePanel from "./app/TracePanel.vue"
import ChatView from "./scenarios/a2ui-chat/ChatView.vue"
import { chatCatalog } from "./scenarios/a2ui-chat/a2ui"
import { busy, conversationId, issues, rendererCapabilities, resetConversation } from "./scenarios/a2ui-chat/chat"

/**
 * 外壳：导航 + 模型条 + 右侧检查器。
 *
 * 外壳本身也用 `@ui-sdk/vue` 的部件搭（Select / Button）——它们进得了
 * `createAgent().snapshot()`，所以「让 driver 操作试验台自己」这条后续能力不需要再改一层结构：
 * 模型选择、新对话、场景切换、清空记录都是真实的可操作控件，而不是手写的 div。
 *
 * 布局与配色走 Tailwind：ui-sdk 的部件是 unstyled 的，样式本来就是宿主的事。
 * 现在只有 A2UI 一个场景；driver 那一格是留位（下一轮接 `@ui-sdk-agent/driver`）。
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
  <div class="grid h-screen grid-rows-[auto_1fr] bg-slate-50">
    <header class="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3">
      <div class="flex items-center gap-3">
        <span
          class="grid size-10 place-items-center rounded-[10px] bg-linear-to-br from-brand-600 to-brand-500 text-[11px] font-bold tracking-wide text-white"
        >A2UI</span>
        <div>
          <h1 class="m-0 text-[15px] font-semibold tracking-tight">agent playground</h1>
          <p class="m-0 mt-0.5 text-xs text-slate-500">模型在对话里生成界面，页面用自己的组件渲染，操作再回到 agent</p>
        </div>
      </div>

      <div class="flex items-center gap-2.5">
        <div class="flex items-center gap-2 text-xs text-slate-500">
          <span>{{ modelLabel }}</span>
          <Select v-model:value="selectedModel" :items="models">
            <SelectTrigger
              :disabled="busy || models.length <= 1"
              class="h-8 min-w-40 justify-between gap-2 rounded-lg border-slate-200 bg-white px-2.5 text-xs font-normal text-slate-900"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="name in models" :key="name" :value="name">{{ name }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          class="h-auto rounded-lg border-slate-200 bg-white px-3 py-1.5 text-xs font-normal text-slate-600 hover:bg-slate-50"
          :disabled="busy"
          @click="reset"
        >
          新对话
        </Button>
      </div>
    </header>

    <main class="grid min-h-0 grid-cols-[190px_minmax(0,1fr)_330px] max-[1180px]:grid-cols-[minmax(0,1fr)_300px]">
      <nav class="flex flex-col gap-1.5 border-r border-slate-200 bg-slate-50/60 px-3 py-[18px] max-[1180px]:hidden">
        <p class="mx-1.5 mb-0.5 mt-2.5 text-[11px] uppercase tracking-wider text-slate-400">场景</p>
        <Button
          class="flex h-auto w-full flex-col items-start gap-0.5 whitespace-normal rounded-lg border-transparent bg-transparent px-2.5 py-2 text-left font-normal hover:bg-slate-100 data-[active=true]:border-brand-200 data-[active=true]:bg-brand-50"
          :data-active="scenario === 'a2ui-chat'"
          @click="scenario = 'a2ui-chat'"
        >
          <strong class="text-[13px] font-semibold text-slate-900">A2UI 对话</strong>
          <span class="text-[11px] text-slate-400">生成式界面 · 双向 RPC</span>
        </Button>
        <Button
          class="flex h-auto w-full flex-col items-start gap-0.5 whitespace-normal rounded-lg border-transparent bg-transparent px-2.5 py-2 text-left font-normal disabled:opacity-50"
          disabled
          title="下一轮接 @ui-sdk-agent/driver"
        >
          <strong class="text-[13px] font-semibold text-slate-900">Driver 桥接</strong>
          <span class="text-[11px] text-slate-400">待接入</span>
        </Button>

        <p class="mx-1.5 mb-0.5 mt-2.5 text-[11px] uppercase tracking-wider text-slate-400">会话</p>
        <p class="m-0 mx-1.5 text-[11px] tabular-nums text-slate-400">{{ conversationId.slice(0, 8) }}…</p>
      </nav>

      <ChatView v-if="scenario === 'a2ui-chat'" class="min-w-0 border-r border-slate-200 bg-white" />

      <aside class="flex flex-col gap-3 overflow-y-auto p-4">
        <section class="rounded-[10px] border border-slate-200 bg-white px-3.5 py-3">
          <h3 class="mb-2 mt-0 text-[13px] font-semibold text-slate-700">这次在验什么</h3>
          <ul class="m-0 list-disc pl-4 text-xs leading-7 text-slate-600">
            <li>提示词由 <code>@a2ui/agent</code> 从 catalog schema 生成，不是我们写死的模板。</li>
            <li>模型输出 <code>&lt;a2ui-json&gt;</code> 块，逐条消息校验后才发给浏览器。</li>
            <li>点按钮 / 填表单会把 action 发回服务端，模型用 <code>updateDataModel</code> 原地改。</li>
            <li>界面能原地更新的前提：服务端每个会话持有一份 <code>RendererState</code>。</li>
          </ul>
        </section>

        <section class="rounded-[10px] border border-slate-200 bg-white px-3.5 py-3">
          <header class="mb-1.5 flex items-center justify-between">
            <h3 class="m-0 text-[13px] font-semibold text-slate-700">能力声明</h3>
            <Button
              class="h-auto rounded-lg border-slate-200 bg-white px-2 py-1 text-xs font-normal text-slate-600 hover:bg-slate-50"
              @click="inspectCapabilities"
            >
              导出
            </Button>
          </header>
          <p v-if="!caps" class="m-0 mb-1.5 text-xs leading-6 text-slate-500">
            发给 agent 的那一份声明。<code>inlineCatalogs</code> 只带自建 catalog —— basic 的 40KB 由
            agent 自带，重发是白烧 token。
          </p>
          <div v-else>
            <p class="m-0 mb-1.5 text-xs text-slate-700">
              <strong>{{ caps.bytes }}</strong> 字节 · 内联
              {{ caps.catalogs.length - caps.skipped.length }} 份 · 跳过 {{ caps.skipped.length }} 份
            </p>
            <ul class="m-0 pl-3.5 text-[11px] leading-7 text-slate-500">
              <li v-for="id in caps.catalogs" :key="id"><code>{{ id }}</code></li>
            </ul>
          </div>
        </section>

        <section class="rounded-[10px] border border-slate-200 bg-white px-3.5 py-3">
          <h3 class="mb-2 mt-0 text-[13px] font-semibold text-slate-700">自建 catalog</h3>
          <p class="m-0 mb-1.5 text-xs leading-6 text-slate-500"><code>{{ chatCatalog.id }}</code></p>
          <p class="m-0 mb-1.5 text-xs leading-6 text-slate-500">
            {{ customComponents.join(" / ") }} —— 这两个组件不在 A2UI 协议里，模型能生成它们，
            靠的就是上面那份内联文档。
          </p>
        </section>

        <section class="rounded-[10px] border border-slate-200 bg-white px-3.5 py-3">
          <TracePanel />
        </section>

        <section v-if="issues.length" class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-3">
          <h3 class="mb-2 mt-0 text-[13px] font-semibold text-slate-700">
            渲染错误 <span class="font-normal text-slate-400">{{ issues.length }}</span>
          </h3>
          <ul class="m-0 pl-3.5 text-xs leading-7 text-red-700">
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
