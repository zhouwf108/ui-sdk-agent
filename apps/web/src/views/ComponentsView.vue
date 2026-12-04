<script setup lang="ts">
import ThemeEditor from "@/components/preview/ThemeEditor.vue"
import ActionDemos from "@/components/preview/demos/ActionDemos.vue"
import DataDemos from "@/components/preview/demos/DataDemos.vue"
import FormDemos from "@/components/preview/demos/FormDemos.vue"
import ModeDemos from "@/components/preview/demos/ModeDemos.vue"
import NavDemos from "@/components/preview/demos/NavDemos.vue"
import OverlayDemos from "@/components/preview/demos/OverlayDemos.vue"
import PartsDemos from "@/components/preview/demos/PartsDemos.vue"
import { Button } from "@ui-sdk/vue/button"
import { clearTheme } from "@/lib/theme"
import { onBeforeUnmount } from "vue"

const SECTIONS = [
  { id: "actions", label: "按钮与操作" },
  { id: "forms", label: "表单与输入" },
  { id: "nav", label: "导航与结构" },
  { id: "overlay", label: "浮层与反馈" },
  { id: "data", label: "数据展示" },
  { id: "modes", label: "模式与状态" },
  { id: "parts", label: "子部件全集" },
]

/** 页面有 55+ 个组件，靠这一排按钮在五个分区之间跳。 */
function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })
}

/**
 * 组件预览 + 在线主题。
 *
 * 左边是 canvas：里面几乎不写 Tailwind，全部交给 `@ui-sdk/core/web.css` 的默认皮肤，
 * 这样改一个 `--ui-*` 变量，画布里的所有组件会立刻跟着变。
 * 右边是主题面板：颜色、圆角、间距、字号、行高、字体，加上几套预设和 CSS 导出。
 *
 * 变量写在 :root 上而不是画布容器上——Dialog / Select / Toast 会 portal 到 body，
 * 只有 :root 上的值它们才读得到。离开页面时还原，免得改过的主题跟着人走去别的页面。
 */
onBeforeUnmount(clearTheme)
</script>

<template>
  <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-8">
    <header class="flex flex-col gap-2">
      <div class="flex flex-wrap items-baseline gap-3">
        <h1 class="text-xl font-semibold tracking-tight text-neutral-900">组件预览</h1>
        <span class="rounded-full bg-neutral-200/70 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
          @ui-sdk/vue
        </span>
      </div>
      <p class="max-w-2xl text-sm leading-relaxed text-neutral-600">
        组件本身不带样式，眼下的样子全部来自
        <code class="rounded bg-neutral-100 px-1 py-0.5 text-[12px] text-neutral-700">@ui-sdk/core/web.css</code>
        这套默认皮肤。右侧改的是它暴露的 CSS 变量，画布里的组件会一起变——包括弹层和通知。
      </p>
    </header>

    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <nav aria-label="跳到分区" class="flex flex-wrap items-center gap-1.5">
          <Button
            v-for="section in SECTIONS"
            :key="section.id"
            type="button"
            class="h-8 px-2.5 text-xs"
            @click="jump(section.id)"
          >
            {{ section.label }}
          </Button>
          <span class="text-[11px] text-neutral-500">共 {{ SECTIONS.length }} 类、55+ 根组件 / 380+ 部件</span>
        </nav>

        <div
          class="rounded-2xl border border-neutral-200 p-5 shadow-sm sm:p-6"
          style="background: var(--ui-background); color: var(--ui-foreground)"
        >
          <ActionDemos />
          <FormDemos />
          <NavDemos />
          <OverlayDemos />
          <DataDemos />
          <ModeDemos />
          <PartsDemos />
        </div>
      </div>

      <ThemeEditor class="lg:sticky lg:top-4" />
    </div>
  </div>
</template>
