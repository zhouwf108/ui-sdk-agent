<script setup lang="ts">
import AgentConfirmHost from "@/components/AgentConfirmHost.vue"
import AppNav from "@/components/AppNav.vue"
import { defineAsyncComponent } from "vue"
import { RouterView } from "vue-router"

/**
 * 调试面板只在开发环境挂载：生产构建里这个三元被静态折叠成 undefined，
 * 动态 import 也随之消失，产物里不会留下面板代码。
 */
const AgentPanel = import.meta.env.DEV
  ? defineAsyncComponent(() => import("@/components/AgentPanel.vue"))
  : undefined
</script>

<template>
  <!-- 键盘用户跳过导航直达内容；平时藏起来，聚焦时出现。 -->
  <a
    href="#main-content"
    class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-neutral-900 focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-neutral-900"
  >
    跳到主要内容
  </a>

  <div class="flex min-h-svh flex-col bg-neutral-50">
    <AppNav />
    <main id="main-content" tabindex="-1" class="flex-1">
      <RouterView />
    </main>
  </div>

  <!-- 常驻，不按 dev 区分：生产里 MCP / 桥同样要有人点头才能写入。 -->
  <AgentConfirmHost />
  <AgentPanel v-if="AgentPanel" />
</template>
