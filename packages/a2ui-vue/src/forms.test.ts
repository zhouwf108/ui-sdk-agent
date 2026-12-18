import { cleanup, fireEvent, render } from "@testing-library/vue"
import { afterEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/core"
import { ICON_PATHS } from "@ui-sdk-a2ui/core"
import type { A2uiAction } from "@ui-sdk-a2ui/core"
import A2uiSurface from "./A2uiSurface.vue"
import { createA2ui } from "./install"

afterEach(cleanup)

function mount(components: unknown[], dataModel: Record<string, unknown> = {}, options: Record<string, unknown> = {}) {
  const actions: A2uiAction[] = []
  const errors: { code: string; message: string }[] = []
  const a2ui = createA2ui({
    ...options,
    onAction: (action) => {
      actions.push(action)
    },
    onError: (issue) => {
      errors.push(issue)
    },
  })
  const view = render(A2uiSurface, { props: { surfaceId: "main" }, global: { plugins: [a2ui] } })
  a2ui.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ])
  return { a2ui, view, actions, errors }
}

describe("内容组件", () => {
  it("Icon 内置枚举画描边路径，svgPath 直传走填充", async () => {
    const { a2ui, view, errors } = mount([
      { id: "root", component: "Column", children: ["home", "custom"] },
      { id: "home", component: "Icon", name: "home" },
      { id: "custom", component: "Icon", name: { svgPath: "M1 1h20" } },
    ])
    await nextTick()

    expect(errors).toEqual([])
    const icons = view.container.querySelectorAll('[data-a2ui-component="Icon"]')
    expect(icons).toHaveLength(2)
    // 没有可访问名就按装饰性图标处理
    expect(icons[0].getAttribute("aria-hidden")).toBe("true")
    expect(icons[0].getAttribute("fill")).toBe("none")
    expect(icons[0].querySelector("path")?.getAttribute("d")).toBe(ICON_PATHS.home)
    expect(icons[1].getAttribute("fill")).toBe("currentColor")
    expect(icons[1].querySelector("path")?.getAttribute("d")).toBe("M1 1h20")
    a2ui.store.dispose()
  })

  it("Icon 的未知枚举名是 schema 错误，整条 createSurface 被拒绝（strict）", async () => {
    const { a2ui, view, errors } = mount([
      { id: "root", component: "Column", children: ["bad", "after"] },
      { id: "bad", component: "Icon", name: "noSuchIcon" },
      { id: "after", component: "Text", text: "after" },
    ])
    await nextTick()

    expect(errors[0]?.code).toBe("VALIDATION_FAILED")
    expect(view.container.querySelector('[data-a2ui-surface]')?.innerHTML).toBe("")
    a2ui.store.dispose()
  })

  it("未知枚举名即使 relaxed 也过不了 schema，surface 不会半渲染", async () => {
    const { a2ui, view, errors } = mount(
      [
        { id: "root", component: "Column", children: ["bad", "after"] },
        { id: "bad", component: "Icon", name: "noSuchIcon" },
        { id: "after", component: "Text", text: "after" },
      ],
      {},
      { strict: false },
    )
    await nextTick()

    // 枚举是 schema 约束，与渲染实现无关：relaxed 只放宽结构校验
    expect(errors[0]?.code).toBe("VALIDATION_FAILED")
    expect(view.container.querySelector("svg")).toBeNull()
    a2ui.store.dispose()
  })

  it("Video / AudioPlayer 只渲染白名单 URL，描述同时是可见标题与可访问名", async () => {
    const { a2ui, view } = mount([
      { id: "root", component: "Column", children: ["v", "vbad", "a", "abad"] },
      { id: "v", component: "Video", url: "https://example.com/a.mp4", posterUrl: "javascript:alert(1)" },
      { id: "vbad", component: "Video", url: "data:text/html,<b>x</b>" },
      { id: "a", component: "AudioPlayer", url: "https://example.com/a.mp3", description: "Intro" },
      { id: "abad", component: "AudioPlayer", url: "file:///etc/passwd" },
    ])
    await nextTick()

    const videos = view.container.querySelectorAll("video")
    expect(videos).toHaveLength(1)
    expect(videos[0].getAttribute("src")).toBe("https://example.com/a.mp4")
    // poster 非法时直接不生成属性，而不是留一个空串
    expect(videos[0].hasAttribute("poster")).toBe(false)

    const audio = view.container.querySelector("audio")!
    expect(audio.getAttribute("src")).toBe("https://example.com/a.mp3")
    expect(audio.getAttribute("aria-label")).toBe("Intro")
    expect(view.getByText("Intro")).toBeTruthy()
    expect(view.container.querySelectorAll("[data-a2ui-invalid-media]")).toHaveLength(2)
    a2ui.store.dispose()
  })
})

describe("表单组件", () => {
  it("TextField 双向绑定：输入写回 dataModel，agent 改 dataModel 回显", async () => {
    const { a2ui, view } = mount(
      [{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }],
      { name: "Ada" },
    )
    await nextTick()

    const input = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(input.value).toBe("Ada")
    expect(view.getByText("Name")).toBeTruthy()

    await fireEvent.update(input, "Grace")
    await nextTick()
    expect(a2ui.store.readData("main", "/name")).toBe("Grace")

    a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Lin" } }])
    await nextTick()
    expect(input.value).toBe("Lin")
    a2ui.store.dispose()
  })

  it("TextField 的 variant 落到不同部件", async () => {
    const { a2ui, view } = mount([
      { id: "root", component: "Column", children: ["long", "num", "secret"] },
      { id: "long", component: "TextField", label: "Bio", value: { "@path": "/bio" }, variant: "longText" },
      { id: "num", component: "TextField", label: "Age", value: { "@path": "/age" }, variant: "number" },
      { id: "secret", component: "TextField", label: "PIN", value: { "@path": "/pin" }, variant: "obscured" },
    ])
    await nextTick()

    expect(view.container.querySelector("textarea")).toBeTruthy()
    expect(view.container.querySelector('[data-slot="number-input-control"]')).toBeTruthy()
    const secret = view.container.querySelector('[data-slot="password-input-control"]')!
    expect(secret.getAttribute("type")).toBe("password")
    expect(secret.hasAttribute("data-agent-secret")).toBe(true)
    a2ui.store.dispose()
  })

  it("@checks 失败时数字框与日期框也拿到红边（底座没写全的两处）", async () => {
    const fails = (path: string, message: string, args: Record<string, unknown>) => ({
      condition: { "@call": "length", args: { value: { "@path": path }, ...args } },
      message,
    })
    const { a2ui, view } = mount(
      [
        { id: "root", component: "Column", children: ["amount", "when"] },
        {
          id: "amount",
          component: "TextField",
          label: "金额",
          variant: "number",
          value: { "@path": "/amount" },
          "@checks": [fails("/amount", "请填写金额", { min: 4 })],
        },
        {
          id: "when",
          component: "DateTimeInput",
          label: "返回日期",
          value: { "@path": "/when" },
          "@checks": [fails("/when", "请选择返回日期", { min: 20 })],
        },
      ],
      // 两个字段都有内容、都不满足 @checks：预填值不合法时应当立刻提示。
      { amount: "12", when: "2024-01-01" },
    )
    await nextTick()

    // 数字框在底座里没有 [data-invalid] 分支，必填只红提示文字。
    const number = view.container.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(number.style.borderColor).toContain("--a2ui-invalid-border")

    // 日期框的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉；这里换淡红环。
    const date = view.container.querySelector('[data-slot="date-input"]') as HTMLElement
    expect(date.style.outlineColor).toContain("color-mix(in oklab")

    // 校验通过后两处内联样式都要撤掉，边框回到底座。
    a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/amount", value: "1234" } }])
    await nextTick()
    const cleared = view.container.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(cleared.style.borderColor).toBe("")
    a2ui.store.dispose()
  })

  it("空字段开局不红：用户写一次才显示校验提示", async () => {
    const { a2ui, view } = mount(
      [
        {
          id: "root",
          component: "TextField",
          label: "金额",
          value: { "@path": "/amount" },
          "@checks": [
            { condition: { "@call": "required", args: { value: { "@path": "/amount" } } }, message: "请填写金额" },
          ],
        },
      ],
      { amount: "" },
    )
    await nextTick()

    // 刚生成的表单：没碰过、没内容 → 不红、不出文案。
    const field = view.container.querySelector('[data-a2ui-component="TextField"]') as HTMLElement
    expect(field.hasAttribute("data-invalid")).toBe(false)
    expect(view.queryByText("请填写金额")).toBeNull()

    // 输入一次再清空：用户碰过这个字段，提示才出来。
    const input = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    await fireEvent.update(input, "1")
    await fireEvent.update(input, "")
    await nextTick()
    expect(view.getByText("请填写金额")).toBeTruthy()
    expect(input.getAttribute("aria-invalid")).toBe("true")
    a2ui.store.dispose()
  })

  it("@checks 失败时 FieldError 出文案，改值后消失", async () => {
    const { a2ui, view } = mount(
      [
        {
          id: "root",
          component: "TextField",
          label: "Email",
          value: { "@path": "/email" },
          "@checks": [
            {
              condition: { "@call": "length", args: { value: { "@path": "/email" }, min: 3 } },
              message: "太短了",
            },
          ],
        },
      ],
      { email: "a" },
    )
    await nextTick()

    expect(view.getByText("太短了")).toBeTruthy()
    const input = view.container.querySelector('[data-slot="input"]')!
    expect(input.getAttribute("aria-invalid")).toBe("true")

    await fireEvent.update(input, "abc")
    await nextTick()
    expect(view.queryByText("太短了")).toBeNull()
    a2ui.store.dispose()
  })

  it("CheckBox 勾选写回布尔值", async () => {
    const { a2ui, view } = mount(
      [{ id: "root", component: "CheckBox", label: "订阅", value: { "@path": "/subscribed" } }],
      { subscribed: false },
    )
    await nextTick()

    const box = view.getByRole("checkbox")
    expect(box.getAttribute("aria-checked")).toBe("false")
    await fireEvent.click(box)
    await nextTick()

    expect(a2ui.store.readData("main", "/subscribed")).toBe(true)
    expect(view.getByRole("checkbox").getAttribute("aria-checked")).toBe("true")
    a2ui.store.dispose()
  })

  it("ChoicePicker 单选写回单元素数组，多选写回字符串数组", async () => {
    const options = [
      { label: "月付", value: "monthly" },
      { label: "年付", value: "yearly" },
    ]
    const { a2ui, view } = mount(
      [
        { id: "root", component: "Column", children: ["one", "many"] },
        {
          id: "one",
          component: "ChoicePicker",
          label: "Plan",
          options,
          value: { "@path": "/plan" },
          variant: "mutuallyExclusive",
        },
        {
          id: "many",
          component: "ChoicePicker",
          label: "Addons",
          options,
          value: { "@path": "/addons" },
          variant: "multipleSelection",
        },
      ],
      { plan: [], addons: [] },
    )
    await nextTick()

    const radios = view.getAllByRole("radio")
    expect(radios).toHaveLength(2)
    await fireEvent.click(radios[1])
    await nextTick()
    expect(a2ui.store.readData("main", "/plan")).toEqual(["yearly"])

    const boxes = view.getAllByRole("checkbox")
    expect(boxes).toHaveLength(2)
    await fireEvent.click(boxes[0])
    await nextTick()
    expect(a2ui.store.readData("main", "/addons")).toEqual(["monthly"])
    a2ui.store.dispose()
  })

  it("ChoicePicker 的 chips 用底座的 ToggleGroup，按下写回 dataModel", async () => {
    const { a2ui, view } = mount(
      [
        {
          id: "root",
          component: "ChoicePicker",
          label: "状态",
          displayStyle: "chips",
          options: [
            { label: "正常", value: "normal" },
            { label: "停用", value: "disabled" },
          ],
          value: { "@path": "/status" },
        },
      ],
      { status: [] },
    )
    await nextTick()

    // chips 的语义就是 role="group" + button[aria-pressed]，正好是部件的形态。
    const group = view.getByRole("group")
    expect(group.getAttribute("data-slot")).toBe("toggle-group")
    expect((group as HTMLElement).style.flexWrap).toBe("wrap")

    const chips = view.getAllByRole("button")
    expect(chips).toHaveLength(2)
    // 单选：按下第二块，仍然只有一个值。
    expect(chips[0].getAttribute("aria-pressed")).toBe("false")
    await fireEvent.click(chips[1])
    await nextTick()

    expect(a2ui.store.readData("main", "/status")).toEqual(["disabled"])
    expect(view.getAllByRole("button")[1].getAttribute("aria-pressed")).toBe("true")
    a2ui.store.dispose()
  })

  it("ChoicePicker 的 filterable 只过滤显示，不动 dataModel", async () => {
    const { a2ui, view } = mount(
      [
        {
          id: "root",
          component: "ChoicePicker",
          label: "City",
          options: [
            { label: "北京", value: "bj" },
            { label: "上海", value: "sh" },
          ],
          value: { "@path": "/city" },
          filterable: true,
        },
      ],
      { city: [] },
    )
    await nextTick()

    expect(view.getAllByRole("radio")).toHaveLength(2)
    const filter = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    await fireEvent.update(filter, "上")
    await nextTick()

    expect(view.getAllByRole("radio")).toHaveLength(1)
    expect(view.getByText("上海")).toBeTruthy()
    expect(a2ui.store.readData("main", "/city")).toEqual([])
    a2ui.store.dispose()
  })

  it("Slider 把 steps 换算成 step，并保留受控值", async () => {
    const { a2ui, view } = mount(
      [
        {
          id: "root",
          component: "Slider",
          label: "Budget",
          min: 0,
          max: 100,
          steps: 5,
          value: { "@path": "/budget" },
        },
      ],
      { budget: 50 },
    )
    await nextTick()

    const thumb = view.getByRole("slider") as HTMLInputElement
    // 5 份 = 4 段，每段 25
    expect(thumb.getAttribute("step")).toBe("25")
    expect(thumb.value).toBe("50")
    expect(view.getByRole("group")).toBeTruthy()
    a2ui.store.dispose()
  })

  it("DateTimeInput 按 enableDate / enableTime 选部件，非法 min 直接丢弃", async () => {
    const { a2ui, view } = mount([
      { id: "root", component: "Column", children: ["date", "time", "both"] },
      { id: "date", component: "DateTimeInput", value: { "@path": "/d" }, enableDate: true },
      { id: "time", component: "DateTimeInput", value: { "@path": "/t" }, enableTime: true, min: "not-a-time" },
      { id: "both", component: "DateTimeInput", value: { "@path": "/dt" }, enableDate: true, enableTime: true },
    ])
    await nextTick()

    expect(view.container.querySelectorAll('[data-slot="date-input"]')).toHaveLength(2)
    expect(view.container.querySelectorAll('[data-slot="time-input"]')).toHaveLength(1)

    const modes = [...view.container.querySelectorAll("[data-a2ui-component='DateTimeInput']")].map((el) =>
      el.getAttribute("data-a2ui-mode"),
    )
    expect(modes).toEqual(["date", "time", "datetime"])

    const timeSegments = view.container.querySelectorAll('[data-slot="time-input-segment"]')
    expect(timeSegments.length).toBeGreaterThan(0)
    a2ui.store.dispose()
  })
})
