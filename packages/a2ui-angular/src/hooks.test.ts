import { Component, provideZonelessChangeDetection, TemplateRef, ViewChild } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { afterEach, describe, expect, it } from "vitest"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import type { A2uiMessage } from "@ui-sdk-a2ui/core"
import { A2uiSurface, createA2ui, provideA2ui, type CreateA2uiOptions } from "../dist/index.js"

/**
 * 宿主模板：`renderText` / `renderMediaFallback` 返回的都是这里的 `TemplateRef`。
 * `let-text` / `let-state` 对应 `$implicit` 上下文 —— 没有上下文时模板拿不到文本，
 * 这两个钩子就只能渲染静态内容。
 */
@Component({
  selector: "a2ui-hooks-host",
  imports: [A2uiSurface],
  template: `
    <ng-template #text let-text><strong data-test-host-text>{{ text }}</strong></ng-template>
    <ng-template #fallback let-state>
      <em [attr.data-test-fallback]="state.status">{{ state.status }}</em>
    </ng-template>
    <a2ui-surface surfaceId="main" />
  `,
})
class HooksHost {
  @ViewChild("text", { static: true }) text!: TemplateRef<unknown>
  @ViewChild("fallback", { static: true }) fallback!: TemplateRef<unknown>
}

interface Mounted {
  renderer: ReturnType<typeof createA2ui>
  root: HTMLElement
  flush(): void
}

function mount(components: unknown[], options: CreateA2uiOptions = {}): Mounted {
  let host: HooksHost | null = null
  const renderer = createA2ui({
    ...options,
    renderText: () => host!.text,
    renderMediaFallback: () => host!.fallback,
  })

  TestBed.configureTestingModule({
    imports: [HooksHost],
    providers: [provideA2ui(renderer), provideZonelessChangeDetection()],
  })

  const fixture = TestBed.createComponent(HooksHost)
  host = fixture.componentInstance

  renderer.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel: {}, components },
    },
  ] as A2uiMessage[])

  const flush = () => {
    fixture.detectChanges()
    fixture.detectChanges()
    fixture.detectChanges()
  }
  flush()

  return { renderer, root: fixture.nativeElement as HTMLElement, flush }
}

afterEach(() => {
  TestBed.resetTestingModule()
})

describe("宿主渲染钩子", () => {
  it("renderText 用 TemplateRef 渲染，模板通过 let-text 拿到文本", () => {
    const { renderer, root } = mount([{ id: "root", component: "Text", text: "Hello" }])

    const text = root.querySelector('[data-a2ui-component="Text"]') as HTMLElement
    expect(text.querySelector("[data-test-host-text]")?.textContent).toBe("Hello")
    expect(text.textContent).toBe("Hello")

    renderer.store.dispose()
  })

  it("Image 加载中由兜底接管，load 之后交回原生 img", () => {
    const { renderer, root, flush } = mount([
      { id: "root", component: "Image", url: "https://example.com/a.png", description: "封面" },
    ])

    const img = root.querySelector('[data-a2ui-component="Image"]') as HTMLImageElement
    const container = img.parentElement as HTMLElement
    expect(container.querySelector("[data-test-fallback]")?.textContent).toBe("loading")
    expect(img.hasAttribute("hidden")).toBe(true)

    img.dispatchEvent(new Event("load"))
    flush()

    expect(container.querySelector("[data-test-fallback]")).toBeNull()
    expect(img.hasAttribute("hidden")).toBe(false)

    renderer.store.dispose()
  })

  it("Video 失败态由兜底接管", () => {
    const { renderer, root, flush } = mount([
      { id: "root", component: "Video", url: "https://example.com/a.mp4" },
    ])

    const element = root.querySelector('[data-a2ui-component="Video"]') as HTMLVideoElement
    const container = element.parentElement as HTMLElement
    element.dispatchEvent(new Event("error"))
    flush()

    expect(container.querySelector("[data-test-fallback]")?.textContent).toBe("error")
    expect(element.hasAttribute("hidden")).toBe(true)

    renderer.store.dispose()
  })
})
