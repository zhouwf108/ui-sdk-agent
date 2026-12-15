import { afterEach, describe, expect, it } from "vitest"
import { destroySurface, flush, mountSurface } from "./test-helpers"

afterEach(() => {
  document.body.replaceChildren()
})

/** 兜底节点带上状态与变体，方便断言"哪一态被接管"。 */
function fallbackOf(state: { status: string; variant: string; description?: string }): HTMLElement {
  const span = document.createElement("span")
  span.setAttribute("data-test-fallback", state.status)
  span.textContent = [state.status, state.variant, state.description ?? ""].join(":")
  return span
}

describe("宿主渲染钩子", () => {
  it("renderText 接管 Text 的内容，返回值可以是纯文本", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "hello" }], {}, {
      host: {
        renderText: (text) => {
          const strong = document.createElement("strong")
          strong.textContent = text.toUpperCase()
          return strong
        },
      },
    })

    const root = mounted.target.querySelector('[data-a2ui-component="Text"]')
    expect(root?.querySelector("strong")?.textContent).toBe("HELLO")

    destroySurface(mounted)
  })

  it("renderText 返回 null 表示这段文本不显示", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "hidden" }], {}, {
      host: { renderText: () => null },
    })

    const root = mounted.target.querySelector('[data-a2ui-component="Text"]')
    expect(root?.textContent).toBe("")

    destroySurface(mounted)
  })

  it("Text 没有钩子时行为不变", () => {
    const mounted = mountSurface([{ id: "root", component: "Text", text: "plain" }])

    expect(mounted.target.querySelector('[data-a2ui-component="Text"]')?.textContent).toBe("plain")

    destroySurface(mounted)
  })

  it("Image 加载中由兜底接管，load 之后交回原生 img", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "Image", url: "https://example.com/a.png", description: "封面" }],
      {},
      { host: { renderMediaFallback: fallbackOf } },
    )

    const root = mounted.target.querySelector('[data-a2ui-component="Image"]') as HTMLElement
    const img = root.querySelector("img") as HTMLImageElement
    const fallback = root.querySelector("[data-test-fallback]")

    expect(fallback?.getAttribute("data-test-fallback")).toBe("loading")
    expect(fallback?.textContent).toBe("loading:mediumFeature:封面")
    expect(img.hasAttribute("hidden")).toBe(true)

    img.dispatchEvent(new Event("load"))

    expect(root.querySelector("[data-test-fallback]")).toBeNull()
    expect(img.hasAttribute("hidden")).toBe(false)

    destroySurface(mounted)
  })

  it("Image 失败态由兜底接管，且原生 img 仍在树里", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "Image", url: "https://example.com/a.png" }],
      {},
      { host: { renderMediaFallback: fallbackOf } },
    )

    const root = mounted.target.querySelector('[data-a2ui-component="Image"]') as HTMLElement
    const img = root.querySelector("img") as HTMLImageElement
    img.dispatchEvent(new Event("error"))

    expect(root.querySelector("[data-test-fallback]")?.getAttribute("data-test-fallback")).toBe("error")
    expect(img.hasAttribute("hidden")).toBe(true)
    // 留在文档里才收得到后续事件
    expect(img.isConnected).toBe(true)

    destroySurface(mounted)
  })

  it("兜底返回 null 时交回原生元素", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "Image", url: "https://example.com/a.png" }],
      {},
      { host: { renderMediaFallback: () => null } },
    )

    const root = mounted.target.querySelector('[data-a2ui-component="Image"]') as HTMLElement
    expect(root.querySelector("[data-test-fallback]")).toBeNull()
    expect(root.querySelector("img")?.hasAttribute("hidden")).toBe(false)

    destroySurface(mounted)
  })

  it("Video 在 loadedmetadata 后交回原生元素", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "Video", url: "https://example.com/a.mp4" }],
      {},
      { host: { renderMediaFallback: fallbackOf } },
    )

    const root = mounted.target.querySelector('[data-a2ui-component="Video"]') as HTMLElement
    const video = root.querySelector("video") as HTMLVideoElement
    expect(root.querySelector("[data-test-fallback]")).toBeTruthy()

    video.dispatchEvent(new Event("loadedmetadata"))

    expect(root.querySelector("[data-test-fallback]")).toBeNull()
    expect(video.hasAttribute("hidden")).toBe(false)

    destroySurface(mounted)
  })

  it("AudioPlayer 的兜底接管播放器，描述标题仍保留", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "AudioPlayer", url: "https://example.com/a.mp3", description: "片头" }],
      {},
      { host: { renderMediaFallback: fallbackOf } },
    )

    const root = mounted.target.querySelector('[data-a2ui-component="AudioPlayer"]') as HTMLElement
    const audio = root.querySelector("audio") as HTMLAudioElement
    expect(root.querySelector("[data-a2ui-audio-description]")?.textContent).toBe("片头")
    expect(root.querySelector("[data-test-fallback]")).toBeTruthy()
    expect(audio.hasAttribute("hidden")).toBe(true)

    audio.dispatchEvent(new Event("loadedmetadata"))

    expect(root.querySelector("[data-test-fallback]")).toBeNull()
    expect(audio.hasAttribute("hidden")).toBe(false)

    destroySurface(mounted)
  })

  it("非法 URL 不进入兜底，只留占位标记", async () => {
    const mounted = mountSurface(
      [{ id: "root", component: "Image", url: "javascript:alert(1)", description: "bad" }],
      {},
      { host: { renderMediaFallback: fallbackOf } },
    )
    await flush()

    const root = mounted.target.querySelector('[data-a2ui-component="Image"]') as HTMLElement
    expect(root.hasAttribute("data-a2ui-invalid-media")).toBe(true)
    expect(root.hasAttribute("hidden")).toBe(true)
    expect(root.querySelector("[data-test-fallback]")).toBeNull()

    destroySurface(mounted)
  })

  it("卸载时摘掉兜底节点与事件监听", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "Image", url: "https://example.com/a.png" }],
      {},
      { host: { renderMediaFallback: fallbackOf } },
    )

    const fallback = mounted.target.querySelector("[data-test-fallback]")
    expect(fallback).toBeTruthy()
    const root = mounted.target.querySelector('[data-a2ui-component="Image"]') as HTMLElement
    const img = root.querySelector("img") as HTMLImageElement

    mounted.unmount()

    expect(fallback?.isConnected).toBe(false)
    // 卸载后的事件不该再触碰已经拆掉的 DOM
    expect(() => img.dispatchEvent(new Event("load"))).not.toThrow()

    destroySurface(mounted)
  })
})
