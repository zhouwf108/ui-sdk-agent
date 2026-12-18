import { cleanup, fireEvent, render } from "@testing-library/svelte"
import { afterEach, describe, expect, it } from "vitest"
import A2uiStandalone from "../src/A2uiStandalone.svelte"
import { createA2ui } from "../src/install"
import { createSurfaceMessages, flush, mountSurface } from "./helpers"

afterEach(cleanup)

async function fire(element: Element, event: "input" | "click", value?: string): Promise<void> {
  if (event === "input") await fireEvent.input(element, { target: { value } })
  else await fireEvent.click(element)
}

describe("表单组件", () => {
  it("TextField 双向：输入写回 dataModel，updateDataModel 回读", async () => {
    const { a2ui, view } = await mountSurface(
      [{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }],
      { name: "Ada" },
    )

    const input = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(input.value).toBe("Ada")
    expect(view.getByText("Name")).toBeTruthy()

    await fire(input, "input", "Grace")
    expect(a2ui.store.readData("main", "/name")).toBe("Grace")

    await flush(() => {
      a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Lin" } }])
    })
    expect((view.container.querySelector('[data-slot="input"]') as HTMLInputElement).value).toBe("Lin")
    a2ui.store.dispose()
  })

  it("TextField 的 variant 落到不同部件", async () => {
    const { a2ui, view } = await mountSurface([
      { id: "root", component: "Column", children: ["long", "num", "secret"] },
      { id: "long", component: "TextField", label: "Bio", value: { "@path": "/bio" }, variant: "longText" },
      { id: "num", component: "TextField", label: "Age", value: { "@path": "/age" }, variant: "number" },
      { id: "secret", component: "TextField", label: "PIN", value: { "@path": "/pin" }, variant: "obscured" },
    ])

    expect(view.container.querySelector("textarea")).toBeTruthy()
    expect(view.container.querySelector('[data-slot="number-input-control"]')).toBeTruthy()
    const secret = view.container.querySelector('[data-slot="password-input-control"]') as HTMLElement
    expect(secret.getAttribute("type")).toBe("password")
    // 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则
    expect(secret.hasAttribute("data-agent-secret")).toBe(true)
    a2ui.store.dispose()
  })

  it("@checks 失败时数字框与日期框也拿到红边（底座没写全的两处）", async () => {
    const fails = (path: string, message: string, args: Record<string, unknown>) => ({
      condition: { "@call": "length", args: { value: { "@path": path }, ...args } },
      message,
    })
    const { a2ui, view } = await mountSurface(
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

    // 数字框在底座里没有 [data-invalid] 分支，必填只红提示文字。
    const number = view.container.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(number.style.borderColor).toContain("--a2ui-invalid-border")

    // 日期框的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉；这里换淡红环。
    const date = view.container.querySelector('[data-slot="date-input"]') as HTMLElement
    expect(date.style.outlineColor).toContain("color-mix(in oklab")

    // 校验通过后内联样式要撤掉，边框回到底座。
    await flush(() => {
      a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/amount", value: "1234" } }])
    })
    const cleared = view.container.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(cleared.style.borderColor).toBe("")
    a2ui.store.dispose()
  })

  it("空字段开局不红：用户写一次才显示校验提示", async () => {
    const { a2ui, view } = await mountSurface(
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

    // 刚生成的表单：没碰过、没内容 → 不红、不出文案。
    const input = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(view.queryByText("请填写金额")).toBeNull()
    expect(input.getAttribute("aria-invalid")).not.toBe("true")

    // 输入一次再清空：用户碰过这个字段，提示才出来。
    await fire(input, "input", "1")
    await fire(input, "input", "")
    expect(view.getByText("请填写金额")).toBeTruthy()
    expect(input.getAttribute("aria-invalid")).toBe("true")
    a2ui.store.dispose()
  })

  it("@checks 失败时 FieldError 出文案，改值后消失", async () => {
    const { a2ui, view } = await mountSurface(
      [
        {
          id: "root",
          component: "TextField",
          label: "Email",
          value: { "@path": "/email" },
          "@checks": [{ condition: { "@call": "length", args: { value: { "@path": "/email" }, min: 3 } }, message: "太短了" }],
        },
      ],
      { email: "a" },
    )

    expect(view.getByText("太短了")).toBeTruthy()
    const input = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(input.getAttribute("aria-invalid")).toBe("true")

    await fire(input, "input", "abc")
    expect(view.queryByText("太短了")).toBeNull()
    a2ui.store.dispose()
  })

  it("CheckBox 勾选写回布尔值", async () => {
    const { a2ui, view } = await mountSurface(
      [{ id: "root", component: "CheckBox", label: "订阅", value: { "@path": "/subscribed" } }],
      { subscribed: false },
    )

    const box = view.getByRole("checkbox")
    expect(box.getAttribute("aria-checked")).toBe("false")
    await fire(box, "click")

    expect(a2ui.store.readData("main", "/subscribed")).toBe(true)
    expect(view.getByRole("checkbox").getAttribute("aria-checked")).toBe("true")
    a2ui.store.dispose()
  })

  it("ChoicePicker 单选写回单元素数组，多选写回字符串数组", async () => {
    const options = [
      { label: "月付", value: "monthly" },
      { label: "年付", value: "yearly" },
    ]
    const { a2ui, view } = await mountSurface(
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

    const radios = view.getAllByRole("radio")
    expect(radios).toHaveLength(2)
    await fire(radios[1], "click")
    expect(a2ui.store.readData("main", "/plan")).toEqual(["yearly"])

    const boxes = view.getAllByRole("checkbox")
    expect(boxes).toHaveLength(2)
    await fire(boxes[0], "click")
    expect(a2ui.store.readData("main", "/addons")).toEqual(["monthly"])
    a2ui.store.dispose()
  })

  it("ChoicePicker 的 chips 用底座的 ToggleGroup，按下写回 dataModel", async () => {
    const { a2ui, view } = await mountSurface(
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

    // chips 的语义就是 role="group" + button[aria-pressed]，正好是部件的形态。
    const group = view.getByRole("group")
    expect(group.getAttribute("data-slot")).toBe("toggle-group")
    expect((group as HTMLElement).style.flexWrap).toBe("wrap")

    const chips = view.getAllByRole("button")
    expect(chips).toHaveLength(2)
    expect(chips[0].getAttribute("aria-pressed")).toBe("false")
    await fire(chips[1], "click")

    expect(a2ui.store.readData("main", "/status")).toEqual(["disabled"])
    expect(view.getAllByRole("button")[1].getAttribute("aria-pressed")).toBe("true")
    a2ui.store.dispose()
  })

  it("ChoicePicker 的 filterable 只过滤显示，不动 dataModel", async () => {
    const { a2ui, view } = await mountSurface(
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

    expect(view.getAllByRole("radio")).toHaveLength(2)
    const filter = view.container.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(filter.getAttribute("type")).toBe("search")

    await fire(filter, "input", "北")
    expect(view.getAllByRole("radio")).toHaveLength(1)
    expect(view.getByText("北京")).toBeTruthy()
    expect(a2ui.store.readData("main", "/city")).toEqual([])
    a2ui.store.dispose()
  })

  it("Slider 的 steps 是离散份数，越界值被夹在区间内", async () => {
    const { a2ui, view } = await mountSurface(
      [
        {
          id: "root",
          component: "Slider",
          label: "Volume",
          value: { "@path": "/volume" },
          min: 0,
          max: 100,
          steps: 3,
        },
      ],
      { volume: 150 },
    )

    const thumb = view.container.querySelector('[data-slot="slider-thumb"]') as HTMLElement
    const range = thumb.querySelector("input") as HTMLInputElement
    expect(range.value).toBe("100")
    expect(range.getAttribute("max")).toBe("100")
    expect(range.getAttribute("step")).toBe("50")

    // 拖动不是"本地改值"：滑块写回 dataModel，再由 dataModel 决定显示值
    await fireEvent.input(range, { target: { value: "50" } })
    expect(a2ui.store.readData("main", "/volume")).toBe(50)
    a2ui.store.dispose()
  })

  it("DateTimeInput 按 enableDate / enableTime 选部件，并把 ISO 值写回", async () => {
    const { a2ui, view } = await mountSurface(
      [
        { id: "root", component: "Column", children: ["day", "clock"] },
        { id: "day", component: "DateTimeInput", label: "日期", value: { "@path": "/day" }, enableDate: true },
        { id: "clock", component: "DateTimeInput", label: "时间", value: { "@path": "/clock" }, enableTime: true },
      ],
      { day: "2026-12-18", clock: "14:30" },
    )

    const modes = [...view.container.querySelectorAll("[data-a2ui-mode]")].map((element) =>
      element.getAttribute("data-a2ui-mode"),
    )
    expect(modes).toEqual(["date", "time"])

    // 两种形态都落在一个 ISO 8601 值上；值由部件写回 dataModel
    const date = view.container.querySelector('[data-a2ui-mode="date"] input[type="hidden"]') as HTMLInputElement
    const time = view.container.querySelector('[data-a2ui-mode="time"] input[type="hidden"]') as HTMLInputElement
    expect(date.value).toBe("2026-12-18")
    expect(time.value).toBe("14:30")

    const dateSegments = [...view.container.querySelectorAll('[data-a2ui-mode="date"] input:not([type="hidden"])')]
    expect(dateSegments.map((node) => (node as HTMLInputElement).value)).toEqual(["12", "18", "2026"])

    // 段输入：改"日"这一格，部件把新值合成 ISO 字符串写回 dataModel
    await fireEvent.input(dateSegments[1], { target: { value: "20" } })
    expect(a2ui.store.readData("main", "/day")).toBe("2026-12-20")

    const timeSegments = [...view.container.querySelectorAll('[data-a2ui-mode="time"] input:not([type="hidden"])')]
    await fireEvent.input(timeSegments[1], { target: { value: "45" } })
    expect(a2ui.store.readData("main", "/clock")).toBe("14:45")

    a2ui.store.dispose()
  })

  it("deleteSurface 之后 surface 清空", async () => {
    const actions: unknown[] = []
    const a2ui = createA2ui({ onAction: (action) => actions.push(action) })
    const view = render(A2uiStandalone, {
      props: { store: a2ui.store, registry: a2ui.registry, surfaceId: "main" },
    })
    await flush()
    await flush(() => a2ui.process(createSurfaceMessages([{ id: "root", component: "Text", text: "临时" }])))

    expect(view.container.textContent).toContain("临时")
    await flush(() => {
      a2ui.process([{ version: "1.0", deleteSurface: { surfaceId: "main" } }])
    })
    const surface = view.container.querySelector("[data-a2ui-surface]") as HTMLElement
    expect(surface.textContent).toBe("")
    expect(surface.querySelector("[data-a2ui-component]")).toBeNull()
    a2ui.store.dispose()
  })
})
