import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiMessage } from "@ui-sdk-a2ui/core"
import { A2uiSurface } from "./A2uiSurface"
import { createA2ui, type CreateA2uiOptions } from "./install"

afterEach(cleanup)

function mount(
  components: unknown[],
  options: Pick<CreateA2uiOptions, "renderText" | "renderMediaFallback"> = {},
) {
  const a2ui = createA2ui(options)
  const view = render(
    <a2ui.Provider>
      <A2uiSurface surfaceId="main" />
    </a2ui.Provider>,
  )
  act(() => {
    a2ui.process([
      {
        version: "1.0",
        createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel: {}, components },
      },
    ] as A2uiMessage[])
  })
  return { a2ui, view }
}

describe("宿主渲染钩子", () => {
  it("renderText 接管 Text 的内容", () => {
    const { a2ui, view } = mount([{ id: "root", component: "Text", text: "Hello" }], {
      renderText: (text) => <strong data-test-host-text>{text}</strong>,
    })

    const text = view.container.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.querySelector("[data-test-host-text]")?.textContent).toBe("Hello")

    a2ui.store.dispose()
  })

  it("Image 加载中由兜底接管，load 之后交回原生 img", () => {
    const { a2ui, view } = mount(
      [{ id: "root", component: "Image", url: "https://example.com/a.png", description: "封面" }],
      { renderMediaFallback: (state) => <em data-test-fallback={state.status}>{state.status}</em> },
    )

    const img = view.container.querySelector('[data-a2ui-component="Image"]') as HTMLImageElement
    expect(view.container.querySelector("[data-test-fallback]")?.textContent).toBe("loading")
    expect(img.hasAttribute("hidden")).toBe(true)

    act(() => {
      img.dispatchEvent(new Event("load"))
    })

    expect(view.container.querySelector("[data-test-fallback]")).toBeNull()
    expect(img.hasAttribute("hidden")).toBe(false)

    a2ui.store.dispose()
  })

  it("Video 失败态由兜底接管，原生 video 仍在树里", () => {
    const { a2ui, view } = mount([{ id: "root", component: "Video", url: "https://example.com/a.mp4" }], {
      renderMediaFallback: (state) => <em data-test-fallback={state.status}>{state.status}</em>,
    })

    const video = view.container.querySelector("video") as HTMLVideoElement
    act(() => {
      video.dispatchEvent(new Event("error"))
    })

    expect(view.container.querySelector("[data-test-fallback]")?.textContent).toBe("error")
    expect(video.hasAttribute("hidden")).toBe(true)
    expect(video.isConnected).toBe(true)

    a2ui.store.dispose()
  })
})
