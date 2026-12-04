<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { computed, onMounted, ref } from "vue"
import {
  COLOR_TOKENS,
  FONT_STACKS,
  RANGE_TOKENS,
  THEME_PRESETS,
  applyPreset,
  overrides,
  resolveColor,
  setToken,
  themeCss,
  toHex,
  type ThemePreset,
} from "@/lib/theme"

/**
 * 主题面板：只做两件事——把 `--ui-*` 变量读出来给人看，把人的修改写回去。
 * 面板自身的骨架用 Tailwind，免得主题把「改主题的地方」也一起改瞎；
 * 但预设按钮用 ui-sdk 的 Button，改主色时它们会跟着变，正好当实时预览。
 */

const resolved = ref<Record<string, string>>({})
const active = ref<string>("default")
const copied = ref(false)

onMounted(() => {
  const next: Record<string, string> = {}
  for (const item of COLOR_TOKENS) next[item.token] = resolveColor(item.token)
  resolved.value = next
})

/** 有覆盖用覆盖，没覆盖用样式表算出来的值。 */
function valueOf(token: string): string {
  return overrides[token] ?? resolved.value[token] ?? ""
}

function hexOf(token: string): string {
  return toHex(valueOf(token))
}

function touch() {
  active.value = ""
}

function onText(token: string, event: Event) {
  setToken(token, (event.target as HTMLInputElement).value)
  touch()
}

function onPick(token: string, event: Event) {
  setToken(token, (event.target as HTMLInputElement).value)
  touch()
}

function numberOf(token: string, fallback: number): number {
  const raw = overrides[token]
  if (!raw) return fallback
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function onRange(token: string, unit: string, event: Event) {
  const value = (event.target as HTMLInputElement).value
  setToken(token, `${value}${unit}`)
  touch()
}

const fontValue = computed(() => overrides["--ui-font-sans"] ?? "")

function onFont(event: Event) {
  setToken("--ui-font-sans", (event.target as HTMLSelectElement).value)
  touch()
}

function pick(preset: ThemePreset) {
  applyPreset(preset)
  active.value = preset.id
  copied.value = false
}

const activeHint = computed(
  () => THEME_PRESETS.find((preset) => preset.id === active.value)?.hint ?? "已手动微调，不再是预设",
)

const css = computed(() => themeCss())

async function copyCss() {
  try {
    await navigator.clipboard.writeText(css.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  } catch {
    copied.value = false
  }
}

function reset() {
  applyPreset(THEME_PRESETS[0])
  active.value = "default"
}
</script>

<template>
  <aside
    aria-labelledby="theme-title"
    class="flex flex-col gap-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
    style="accent-color: var(--ui-primary)"
  >
    <header class="flex flex-col gap-1.5">
      <div class="flex items-center justify-between gap-2">
        <h2 id="theme-title" class="text-sm font-semibold tracking-tight">在线主题</h2>
        <code class="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500">web.css</code>
      </div>
      <p class="text-xs leading-relaxed text-neutral-500">
        改的是默认皮肤里的 <code class="text-neutral-700">--ui-*</code> 变量，预览区即时生效；离开这个页面会自动还原。
      </p>
    </header>

    <section aria-labelledby="theme-presets" class="flex flex-col gap-2">
      <h3 id="theme-presets" class="text-xs font-semibold uppercase tracking-wide text-neutral-400">预设</h3>
      <div class="grid grid-cols-2 gap-1.5">
        <Button
          v-for="preset in THEME_PRESETS"
          :key="preset.id"
          type="button"
          :data-variant="active === preset.id ? 'solid' : undefined"
          :aria-pressed="active === preset.id"
          class="h-8 justify-center px-2 text-xs"
          @click="pick(preset)"
        >
          {{ preset.label }}
        </Button>
      </div>
      <p class="text-[11px] leading-relaxed text-neutral-500">{{ activeHint }}</p>
    </section>

    <section aria-labelledby="theme-colors" class="flex flex-col gap-2.5">
      <h3 id="theme-colors" class="text-xs font-semibold uppercase tracking-wide text-neutral-400">颜色</h3>
      <ul class="flex flex-col gap-2.5">
        <li v-for="item in COLOR_TOKENS" :key="item.token" class="flex items-start gap-2">
          <span
            aria-hidden="true"
            class="mt-1 size-7 shrink-0 rounded-md border border-neutral-300 shadow-inner"
            :style="{ background: valueOf(item.token) }"
            :title="item.hint"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-baseline justify-between gap-2">
              <label class="text-[11px] font-medium text-neutral-700" :for="`theme-${item.token}`">
                {{ item.label }}
              </label>
              <code class="truncate text-[10px] text-neutral-400">{{ item.token }}</code>
            </div>
            <input
              :id="`theme-${item.token}`"
              class="mt-1 h-7 w-full rounded border border-neutral-300 bg-white px-1.5 font-mono text-[11px] text-neutral-800 outline-none focus-visible:border-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900"
              :value="valueOf(item.token)"
              spellcheck="false"
              autocomplete="off"
              @change="onText(item.token, $event)"
            />
          </div>
          <input
            type="color"
            class="mt-1 size-7 shrink-0 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
            :value="hexOf(item.token)"
            :aria-label="`${item.label}取色`"
            @input="onPick(item.token, $event)"
          />
        </li>
      </ul>
    </section>

    <section aria-labelledby="theme-shape" class="flex flex-col gap-3">
      <h3 id="theme-shape" class="text-xs font-semibold uppercase tracking-wide text-neutral-400">形状与排版</h3>

      <label v-for="item in RANGE_TOKENS" :key="item.token" class="flex flex-col gap-1">
        <span class="flex items-baseline justify-between gap-2">
          <span class="text-[11px] font-medium text-neutral-700">{{ item.label }}</span>
          <output class="font-mono text-[10px] text-neutral-500">
            {{ numberOf(item.token, item.fallback) }}{{ item.unit }}
          </output>
        </span>
        <input
          type="range"
          class="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-neutral-200"
          :min="item.min"
          :max="item.max"
          :step="item.step"
          :value="numberOf(item.token, item.fallback)"
          :aria-label="item.label"
          :title="item.hint"
          @input="onRange(item.token, item.unit, $event)"
        />
      </label>

      <label class="flex flex-col gap-1">
        <span class="text-[11px] font-medium text-neutral-700">字体</span>
        <select
          class="h-8 w-full rounded border border-neutral-300 bg-white px-1.5 text-[11px] text-neutral-800 outline-none focus-visible:border-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900"
          :value="fontValue"
          aria-label="字体"
          @change="onFont"
        >
          <option value="">默认（web.css）</option>
          <option v-for="font in FONT_STACKS" :key="font.label" :value="font.value">
            {{ font.label }}
          </option>
        </select>
      </label>
    </section>

    <section aria-labelledby="theme-export" class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <h3 id="theme-export" class="text-xs font-semibold uppercase tracking-wide text-neutral-400">导出</h3>
        <span class="text-[10px] text-neutral-400">{{ Object.keys(overrides).length }} 个变量</span>
      </div>
      <pre
        class="max-h-40 overflow-auto rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 font-mono text-[10px] leading-relaxed text-neutral-700"
      >{{ css }}</pre>
      <div class="flex gap-1.5">
        <Button type="button" class="h-8 flex-1 justify-center px-2 text-xs" @click="copyCss">
          {{ copied ? "已复制" : "复制 CSS" }}
        </Button>
        <Button type="button" data-variant="solid" class="h-8 flex-1 justify-center px-2 text-xs" @click="reset">
          全部还原
        </Button>
      </div>
    </section>
  </aside>
</template>
