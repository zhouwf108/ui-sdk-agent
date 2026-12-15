import { cleanup, render } from "@testing-library/svelte"
import { tick } from "svelte"
import { afterEach, describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiMessage } from "@ui-sdk-a2ui/core"
import HostHooksHarness from "./HostHooksHarness.svelte"
import { flush } from "./helpers"
import { createA2ui } from "../src/install"

afterEach(cleanup)

async function mount(components: unknown[]) {
  const a2ui = createA2ui()
  const view = render(HostHooksHarness, { props: { store: a2ui.store, registry: a2ui.registry } })
  // 先让 provider 的 context 挂上，再投消息。
  await tick()
  await flush(() =>
    a2ui.process([
      {
        version: "1.0",
        createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel: {}, components },
      },
    ] as A2uiMessage[]),
  )
  return { a2ui, view }
}

describe("宿主渲染钩子", () => {
  it("renderText 用带参数的 snippet 渲染，文本从片段参数拿到", async () => {
    const { a2ui, view } = await mount([{ id: "root", component: "Text", text: "Hello" }])

    const text = view.container.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.querySelector("[data-test-host-text]")?.textContent).toBe("Hello")

    a2ui.store.dispose()
  })

  it("Image 加载中由兜底接管，load 之后交回原生 img", async () => {
    const { a2ui, view } = await mount([
      { id: "root", component: "Image", url: "https://example.com/a.png", description: "封面" },
    ])

    const img = view.container.querySelector('[data-a2ui-component="Image"]') as HTMLImageElement
    expect(view.container.querySelector("[data-test-fallback]")?.textContent).toBe("loading")
    expect(img.hasAttribute("hidden")).toBe(true)

    await flush(() => img.dispatchEvent(new Event("load")))

    expect(view.container.querySelector("[data-test-fallback]")).toBeNull()
    expect(img.hasAttribute("hidden")).toBe(false)

    a2ui.store.dispose()
  })

  it("Video 失败态由兜底接管，原生 video 仍在树里", async () => {
    const { a2ui, view } = await mount([
      { id: "root", component: "Video", url: "https://example.com/a.mp4" },
    ])

    const video = view.container.querySelector("video") as HTMLVideoElement
    await flush(() => video.dispatchEvent(new Event("error")))

    expect(view.container.querySelector("[data-test-fallback]")?.textContent).toBe("error")
    expect(video.hasAttribute("hidden")).toBe(true)
    expect(video.isConnected).toBe(true)

    a2ui.store.dispose()
  })
})
