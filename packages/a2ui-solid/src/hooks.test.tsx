import { flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { mountSurface } from "./test-utils"

afterEach(() => {
  document.body.replaceChildren()
})

function mount(
  components: unknown[],
  options: {
    renderText?: (text: string) => unknown
    renderMediaFallback?: (state: { status: string }) => unknown
  } = {},
) {
  return mountSurface(components, {}, options as never)
}

describe("宿主渲染钩子", () => {
  it("renderText 接管 Text 的内容", () => {
    const { a2ui, host } = mount([{ id: "root", component: "Text", text: "Hello" }], {
      renderText: (text: string) => <strong data-test-host-text>{text}</strong>,
    })

    const text = host.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.querySelector("[data-test-host-text]")?.textContent).toBe("Hello")

    a2ui.store.dispose()
  })

  it("Image 加载中由兜底接管，load 之后交回原生 img", () => {
    const { a2ui, host } = mount(
      [{ id: "root", component: "Image", url: "https://example.com/a.png", description: "封面" }],
      { renderMediaFallback: (state) => <em data-test-fallback={state.status}>{state.status}</em> },
    )

    const img = host.querySelector('[data-a2ui-component="Image"]') as HTMLImageElement
    expect(host.querySelector("[data-test-fallback]")?.textContent).toBe("loading")
    expect(img.hasAttribute("hidden")).toBe(true)

    img.dispatchEvent(new Event("load"))
    flush()

    expect(host.querySelector("[data-test-fallback]")).toBeNull()
    expect(img.hasAttribute("hidden")).toBe(false)

    a2ui.store.dispose()
  })

  it("Video 失败态由兜底接管", () => {
    const { a2ui, host } = mount([{ id: "root", component: "Video", url: "https://example.com/a.mp4" }], {
      renderMediaFallback: (state) => <em data-test-fallback={state.status}>{state.status}</em>,
    })

    const video = host.querySelector("video") as HTMLVideoElement
    video.dispatchEvent(new Event("error"))
    flush()

    expect(host.querySelector("[data-test-fallback]")?.textContent).toBe("error")
    expect(video.hasAttribute("hidden")).toBe(true)

    a2ui.store.dispose()
  })
})
