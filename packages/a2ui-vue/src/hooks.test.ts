import { cleanup, render } from "@testing-library/vue"
import { h, nextTick } from "vue"
import { afterEach, describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiMessage } from "@ui-sdk-a2ui/core"
import A2uiSurface from "./A2uiSurface.vue"
import { createA2ui, type CreateA2uiOptions } from "./install"

afterEach(cleanup)

function mount(components: unknown[], options: CreateA2uiOptions = {}) {
  const a2ui = createA2ui(options)
  const view = render(A2uiSurface, {
    props: { surfaceId: "main" },
    global: { plugins: [a2ui] },
  })
  a2ui.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel: {}, components },
    },
  ] as A2uiMessage[])
  return { a2ui, view }
}

describe("宿主渲染钩子", () => {
  it("renderText 接管 Text 的内容", async () => {
    const { a2ui, view } = mount([{ id: "root", component: "Text", text: "Hello" }], {
      renderText: (text) => h("strong", { "data-test-host-text": "" }, text),
    })
    await nextTick()

    const text = view.container.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.querySelector("[data-test-host-text]")?.textContent).toBe("Hello")

    a2ui.store.dispose()
  })

  it("Image 加载中由兜底接管，load 之后交回原生 img", async () => {
    const { a2ui, view } = mount(
      [{ id: "root", component: "Image", url: "https://example.com/a.png", description: "封面" }],
      { renderMediaFallback: (state) => h("em", { "data-test-fallback": state.status }, state.status) },
    )
    await nextTick()

    const img = view.container.querySelector('[data-a2ui-component="Image"]') as HTMLImageElement
    expect(view.container.querySelector("[data-test-fallback]")?.textContent).toBe("loading")
    expect((img as HTMLElement).style.display).toBe("none")

    img.dispatchEvent(new Event("load"))
    await nextTick()

    expect(view.container.querySelector("[data-test-fallback]")).toBeNull()
    expect((img as HTMLElement).style.display).not.toBe("none")

    a2ui.store.dispose()
  })

  it("Video 失败态由兜底接管", async () => {
    const { a2ui, view } = mount([{ id: "root", component: "Video", url: "https://example.com/a.mp4" }], {
      renderMediaFallback: (state) => h("em", { "data-test-fallback": state.status }, state.status),
    })
    await nextTick()

    const video = view.container.querySelector("video") as HTMLVideoElement
    video.dispatchEvent(new Event("error"))
    await nextTick()

    expect(view.container.querySelector("[data-test-fallback]")?.textContent).toBe("error")

    a2ui.store.dispose()
  })
})
