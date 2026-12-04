<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { useRoute, useRouter } from "vue-router"

/** 导航项；顺序就是页面顺序。 */
const items = [
  { to: "/users", label: "用户管理" },
  { to: "/roles", label: "角色管理" },
  { to: "/preview", label: "组件预览" },
]

const route = useRoute()
const router = useRouter()

const isCurrent = (to: string) => route.path === to || route.path.startsWith(`${to}/`)
</script>

<template>
  <header class="border-b border-neutral-200 bg-white">
    <div class="mx-auto flex h-14 max-w-5xl items-center gap-6 px-6">
      <span class="text-sm font-semibold tracking-tight">ui-sdk 控制台</span>

      <nav aria-label="主导航">
        <ul class="flex items-center gap-1">
          <li v-for="item in items" :key="item.to">
            <!--
              这里用 ui-sdk 的 Button，而不是 RouterLink：<a> 不是 ui-sdk 组件，
              进不了 snapshot，agent 就读不到、也点不动导航。代价是失去"在新标签页
              打开"，换来的是人和 agent 走同一条路径。
            -->
            <Button
              type="button"
              :aria-current="isCurrent(item.to) ? 'page' : undefined"
              class="inline-flex h-9 items-center rounded-md border-transparent px-3 text-sm font-medium shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
              :class="
                isCurrent(item.to)
                  ? 'bg-neutral-900 text-white hover:bg-neutral-800'
                  : 'bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              "
              @click="router.push(item.to)"
            >
              {{ item.label }}
            </Button>
          </li>
        </ul>
      </nav>
    </div>
  </header>
</template>
