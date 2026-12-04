<script setup lang="ts">
import { createPreference } from "@ui-sdk/core"
import { Avatar, AvatarFallback, AvatarImage } from "@ui-sdk/vue/avatar"
import {
  ImageCropper,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperSelection,
  ImageCropperViewport,
} from "@ui-sdk/vue/image-cropper"
import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/vue/meter"
import { Preferences, usePreference } from "@ui-sdk/vue/preferences"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from "@ui-sdk/vue/progress"
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from "@ui-sdk/vue/timeline"
import { Waterfall, WaterfallBar, WaterfallRow, WaterfallRowHeader, type WaterfallData } from "@ui-sdk/vue/waterfall"
import hero from "@/assets/hero.png"
import DemoCard from "../DemoCard.vue"

/** 一个真实的偏好项：密度会被写到 data-density 上，样式再跟着它变。 */
const density = createPreference({
  values: ["comfortable", "compact"],
  defaultValue: "comfortable",
  attribute: "data-density",
})
const densityState = usePreference(density)

const files = [
  { name: "Q3 roadmap.pdf", detail: "2.4 MB" },
  { name: "Launch checklist.md", detail: "12 KB" },
  { name: "Brand assets.zip", detail: "18 MB" },
]

const requests: WaterfallData = [
  { value: "document", label: "/", start: 0, duration: 182 },
  { value: "app-js", label: "app.js", start: 192, duration: 410 },
  { value: "app-css", label: "app.css", start: 205, duration: 120 },
  { value: "api-user", label: "GET /api/me", start: 610, duration: 240 },
]

const avatar =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#dbeafe"/><circle cx="40" cy="31" r="14" fill="#2563eb"/><path d="M12 80c4-17 15-25 28-25s24 8 28 25z" fill="#2563eb"/></svg>',
  )
</script>

<template>
  <section id="data" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4 pt-8">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">数据展示</h2>
      <p class="text-xs" style="color: var(--ui-muted-foreground)">
        进度、时间线、瀑布图这些只读组件，颜色同样全走主题变量。
      </p>
    </header>

    <DemoCard name="Avatar" note="图片加载失败时保留首字母兜底">
      <Avatar class="size-10 overflow-hidden rounded-full">
        <AvatarImage :src="avatar" alt="林书言" />
        <AvatarFallback class="text-xs">林</AvatarFallback>
      </Avatar>
      <Avatar class="size-10 overflow-hidden rounded-full">
        <AvatarImage src="/missing-avatar.png" alt="陈可" />
        <AvatarFallback class="text-xs">陈</AvatarFallback>
      </Avatar>
    </DemoCard>

    <DemoCard name="Progress" note="value 表示完成度，没有 value 就是不确定态" stack>
      <div class="flex w-72 flex-col gap-1">
        <Progress :value="62">
          <div class="flex items-baseline justify-between text-[11px]">
            <ProgressLabel>上传中</ProgressLabel>
            <ProgressValue />
          </div>
          <ProgressTrack class="mt-1">
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
        <Progress class="mt-3">
          <ProgressLabel class="text-[11px]">正在连接…</ProgressLabel>
          <ProgressTrack class="mt-1">
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
    </DemoCard>

    <DemoCard name="Meter" note="带量程的测量值，比如用量、配额" stack>
      <div class="w-72">
        <Meter :value="72" :max="100">
          <div class="flex items-baseline justify-between text-[11px]">
            <MeterLabel>存储空间</MeterLabel>
            <MeterValue />
          </div>
          <MeterTrack class="mt-1">
            <MeterIndicator />
          </MeterTrack>
        </Meter>
      </div>
    </DemoCard>

    <DemoCard name="Timeline" note="按时间排的事件，连接线只是装饰" stack>
      <div class="w-80">
        <Timeline aria-label="活动记录">
          <TimelineItem>
            <TimelineMarker />
            <TimelineConnector />
            <TimelineTitle class="text-xs font-medium">发布到生产</TimelineTitle>
            <TimelineTime datetime="2026-11-10T14:32" class="text-[10px]">14:32</TimelineTime>
            <TimelineDescription class="text-[11px]">2.4.1 已经上线。</TimelineDescription>
          </TimelineItem>
          <TimelineItem>
            <TimelineMarker />
            <TimelineTitle class="text-xs font-medium">合并改动</TimelineTitle>
            <TimelineTime datetime="2026-11-10T11:05" class="text-[10px]">11:05</TimelineTime>
            <TimelineDescription class="text-[11px]">三条 PR 合入主分支。</TimelineDescription>
          </TimelineItem>
        </Timeline>
      </div>
    </DemoCard>

    <DemoCard name="Waterfall" note="共享时间轴上的请求条，按 items 里的层级缩进" stack>
      <div class="w-full max-w-xl">
        <Waterfall aria-label="网络请求" :items="requests">
          <WaterfallRow v-for="request in requests" :key="request.value" :value="request.value">
            <WaterfallRowHeader>{{ request.label }}</WaterfallRowHeader>
            <WaterfallBar />
          </WaterfallRow>
        </Waterfall>
      </div>
    </DemoCard>

    <DemoCard name="Image Cropper" note="拖动选区、拉右下角改大小，方向键也能调" stack>
      <div class="w-72">
        <ImageCropper aria-label="封面图" :src="hero" :aspect-ratio="3">
          <ImageCropperViewport style="height: 11rem">
            <ImageCropperImage alt="封面图" />
            <ImageCropperSelection />
            <ImageCropperHandle position="nw" />
            <ImageCropperHandle position="se" />
          </ImageCropperViewport>
        </ImageCropper>
      </div>
    </DemoCard>

    <DemoCard name="Preferences" note="把偏好写成 data-* 属性，样式跟着属性走" stack>
      <Preferences :preferences="[density]">
        <div class="flex flex-col gap-2">
          <div class="flex gap-2" role="group" aria-label="密度">
            <button
              v-for="option in ['comfortable', 'compact']"
              :key="option"
              type="button"
              class="h-7 rounded-md px-2.5 text-[11px]"
              :aria-pressed="densityState.value === option"
              :style="
                densityState.value === option
                  ? { background: 'var(--ui-primary)', color: 'var(--ui-primary-foreground)' }
                  : { border: '1px solid var(--ui-input)', background: 'var(--ui-background)', color: 'var(--ui-foreground)' }
              "
              @click="density.set(option, { reason: 'press', event: $event })"
            >
              {{ option === "compact" ? "紧凑" : "舒适" }}
            </button>
          </div>
          <ul class="flex flex-col text-xs" aria-label="文件">
            <li
              v-for="file in files"
              :key="file.name"
              class="flex items-baseline justify-between border-b"
              :class="densityState.value === 'compact' ? 'py-1' : 'py-2'"
              style="border-color: var(--ui-border)"
            >
              <span>{{ file.name }}</span>
              <span class="text-[10px]" style="color: var(--ui-muted-foreground)">{{ file.detail }}</span>
            </li>
          </ul>
          <code class="text-[10px]" style="color: var(--ui-muted-foreground)">data-density="{{ densityState.value }}"</code>
        </div>
      </Preferences>
    </DemoCard>
  </section>
</template>
