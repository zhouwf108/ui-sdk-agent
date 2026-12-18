/**
 * 外壳自测：模型选择、新对话、场景切换、发送、运行记录，全是 `@ui-sdk/vue` 的部件。
 *
 * 为什么值得测：这是「让 driver 操作试验台本身」的前提 —— 只有真实部件才会进
 * `createAgent().snapshot()`，手写的 `<button>` 看不见。一旦有人改回原生控件，这条先亮。
 *
 * 同时钉住 Tailwind 改造没有改变可访问名（部件里 `data-slot` 就是选样式与断言的锚点）。
 */
import { createApp, nextTick, type App as VueApp } from "vue"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { a2ui } from "../scenarios/a2ui-chat/a2ui"
import { traceClear, traceStart } from "./trace"
import App from "../App.vue"

let app: VueApp | null = null
let host: HTMLElement

beforeEach(() => {
  // 挂载即请求 `/api/health`：这里只关心 DOM，不关心模型列表。
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        protocolVersion: "1.0",
        model: { kind: "scripted", models: ["scripted"], defaultModel: "scripted" },
        catalogs: [],
        sessions: 0,
      }),
    })),
  )
  traceClear()
  host = document.createElement("div")
  document.body.appendChild(host)
  app = createApp(App)
  app.use(a2ui)
  app.mount(host)
})

afterEach(() => {
  app?.unmount()
  app = null
  host.remove()
  traceClear()
  vi.unstubAllGlobals()
})

function labels(selector: string): string[] {
  return [...host.querySelectorAll(selector)].map((node) => node.textContent?.trim() ?? "")
}

describe("试验台外壳", () => {
  it("顶栏与侧栏的控件是 ui-sdk 部件，不是手写 button", async () => {
    await nextTick()

    // 模型选择：Select 的 trigger 是 combobox，值在 SelectValue 里。
    const trigger = host.querySelector('[data-slot="select-trigger"]')
    expect(trigger, "模型选择器应该是 Select 部件").toBeTruthy()
    expect(trigger!.textContent).toContain("scripted")

    const names = labels('[data-slot="button"]')
    expect(names.some((text) => text.includes("新对话"))).toBe(true)
    expect(names.some((text) => text.includes("A2UI 对话"))).toBe(true)
    expect(names.some((text) => text.includes("导出"))).toBe(true)
    // 空对话时的三个示例问题也是 Button。
    expect(names.some((text) => text.includes("差旅报销单"))).toBe(true)
  })

  it("输入区是 Textarea + Button，可访问名仍是「发送」", async () => {
    await nextTick()

    const textarea = host.querySelector('[data-slot="textarea"]') as HTMLTextAreaElement | null
    expect(textarea, "输入框应该是 Textarea 部件").toBeTruthy()
    expect(textarea!.placeholder).toContain("Enter 发送")

    const send = [...host.querySelectorAll('[data-slot="button"]')].find((node) =>
      node.textContent?.includes("发送"),
    ) as HTMLButtonElement | undefined
    expect(send, "发送按钮应该是 Button 部件").toBeTruthy()
    // 空草稿时禁用：状态来自 native disabled，driver / 读屏都认这个。
    expect(send!.disabled).toBe(true)
  })

  it("运行记录的每一行也是 Button：agent 能展开、能清空", async () => {
    traceStart("chat", "POST /api/chat", "脚本模型 · 1.2s")
    await nextTick()

    const names = labels('[data-slot="button"]')
    expect(names.some((text) => text.includes("清空"))).toBe(true)
    expect(names.some((text) => text.includes("POST /api/chat"))).toBe(true)
  })
})
