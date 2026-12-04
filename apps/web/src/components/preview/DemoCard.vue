<script setup lang="ts">
/** 一张组件展示卡：名字 + 一句说明 + 一块能直接玩的示例。 */
defineProps<{
  name: string
  note?: string
  /** 内容需要整行排布时打开，比如表格、日历、瀑布图。 */
  stack?: boolean
}>()
</script>

<template>
  <article
    class="flex flex-col gap-3 border-t py-5 first:border-t-0 first:pt-0"
    style="border-color: var(--ui-border)"
  >
    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h3 class="text-[13px] font-semibold tracking-tight" style="color: var(--ui-foreground)">
        {{ name }}
      </h3>
      <p v-if="note" class="text-[11px] leading-relaxed" style="color: var(--ui-muted-foreground)">
        {{ note }}
      </p>
    </header>
    <div :class="stack ? 'flex w-full flex-col gap-3' : 'flex flex-wrap items-center gap-3'">
      <slot />
    </div>
  </article>
</template>
