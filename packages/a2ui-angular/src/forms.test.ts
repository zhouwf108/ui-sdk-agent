import { TestBed } from "@angular/core/testing"
import { afterEach, describe, expect, it } from "vitest"
import { click, mountSurface, typeInto } from "./test-utils"

afterEach(() => {
  TestBed.resetTestingModule()
})

describe("表单组件", () => {
  it("TextField 双向：输入写回 dataModel，updateDataModel 回读", () => {
    const { renderer, fixture, flush } = mountSurface(
      [{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }],
      { name: "Ada" },
    )

    const input = fixture.nativeElement.querySelector("input") as HTMLInputElement
    expect(input.value).toBe("Ada")
    expect(fixture.nativeElement.textContent).toContain("Name")

    typeInto(input, "Grace")
    flush()
    expect(renderer.store.readData("main", "/name")).toBe("Grace")

    renderer.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Lin" } }])
    flush()
    expect((fixture.nativeElement.querySelector("input") as HTMLInputElement).value).toBe("Lin")
    renderer.store.dispose()
  })

  it("TextField 的 variant 落到不同部件", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Column", children: ["long", "num", "secret"] },
      { id: "long", component: "TextField", label: "Bio", value: { "@path": "/bio" }, variant: "longText" },
      { id: "num", component: "TextField", label: "Age", value: { "@path": "/age" }, variant: "number" },
      { id: "secret", component: "TextField", label: "PIN", value: { "@path": "/pin" }, variant: "obscured" },
    ])

    expect(fixture.nativeElement.querySelector("textarea")).toBeTruthy()
    expect(fixture.nativeElement.querySelector('[data-slot="number-input-control"]')).toBeTruthy()

    const secret = fixture.nativeElement.querySelector('[data-slot="password-input-control"]') as HTMLInputElement
    expect(secret.getAttribute("type")).toBe("password")
    // 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则
    expect(secret.hasAttribute("data-agent-secret")).toBe(true)
    renderer.store.dispose()
  })

  it("@checks 失败时数字框与日期框也拿到红边（底座没写全的两处）", () => {
    const fails = (path: string, message: string, args: Record<string, unknown>) => ({
      condition: { "@call": "length", args: { value: { "@path": path }, ...args } },
      message,
    })
    const { renderer, fixture } = mountSurface(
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
    const number = fixture.nativeElement.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(number.style.borderColor).toContain("--a2ui-invalid-border")

    // 日期框的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉；这里换淡红环。
    const date = fixture.nativeElement.querySelector('[data-slot="date-input"]') as HTMLElement
    expect(date.style.outlineColor).toContain("color-mix(in oklab")
    renderer.store.dispose()
  })

  it("空字段开局不红：用户写一次才显示校验提示", () => {
    const { renderer, fixture, flush } = mountSurface(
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
    const input = fixture.nativeElement.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(fixture.nativeElement.textContent).not.toContain("请填写金额")
    expect(input.getAttribute("aria-invalid")).not.toBe("true")

    // 输入一次再清空：用户碰过这个字段，提示才出来。
    typeInto(input, "1")
    flush()
    typeInto(input, "")
    flush()
    expect(fixture.nativeElement.textContent).toContain("请填写金额")
    expect(input.getAttribute("aria-invalid")).toBe("true")
    renderer.store.dispose()
  })

  it("@checks 失败时 FieldError 出文案，改值后消失", () => {
    const { renderer, fixture, flush } = mountSurface(
      [
        {
          id: "root",
          component: "TextField",
          label: "Email",
          value: { "@path": "/email" },
          "@checks": [
            { condition: { "@call": "length", args: { value: { "@path": "/email" }, min: 3 } }, message: "太短了" },
          ],
        },
      ],
      { email: "a" },
    )

    expect(fixture.nativeElement.textContent).toContain("太短了")
    const input = fixture.nativeElement.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-invalid")).toBe("true")

    typeInto(input, "abc")
    flush()
    expect(fixture.nativeElement.textContent).not.toContain("太短了")
    renderer.store.dispose()
  })

  it("CheckBox 勾选写回布尔值", () => {
    const { renderer, fixture, flush } = mountSurface(
      [{ id: "root", component: "CheckBox", label: "订阅", value: { "@path": "/subscribed" } }],
      { subscribed: false },
    )

    const box = fixture.nativeElement.querySelector('[role="checkbox"]') as HTMLElement
    expect(box.getAttribute("aria-checked")).toBe("false")

    click(box)
    flush()

    expect(renderer.store.readData("main", "/subscribed")).toBe(true)
    expect(fixture.nativeElement.querySelector('[role="checkbox"]')?.getAttribute("aria-checked")).toBe("true")
    renderer.store.dispose()
  })

  it("ChoicePicker 单选写回单元素数组，多选写回字符串数组", () => {
    const options = [
      { label: "月付", value: "monthly" },
      { label: "年付", value: "yearly" },
    ]
    const { renderer, fixture, flush } = mountSurface(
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

    const radios = fixture.nativeElement.querySelectorAll('[role="radio"]') as NodeListOf<HTMLElement>
    expect(radios).toHaveLength(2)
    click(radios[1])
    flush()
    expect(renderer.store.readData("main", "/plan")).toEqual(["yearly"])

    const boxes = fixture.nativeElement.querySelectorAll('[role="checkbox"]') as NodeListOf<HTMLElement>
    expect(boxes).toHaveLength(2)
    click(boxes[0])
    flush()
    expect(renderer.store.readData("main", "/addons")).toEqual(["monthly"])
    renderer.store.dispose()
  })

  it("ChoicePicker 的 chips 用底座的 ToggleGroup，按下写回 dataModel", () => {
    const { renderer, fixture, flush } = mountSurface(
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
    const group = fixture.nativeElement.querySelector('[role="group"]') as HTMLElement
    expect(group.getAttribute("data-slot")).toBe("toggle-group")
    expect(group.style.flexWrap).toBe("wrap")

    const chips = fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLElement>
    expect(chips).toHaveLength(2)
    expect(chips[0].getAttribute("aria-pressed")).toBe("false")
    click(chips[1])
    flush()

    expect(renderer.store.readData("main", "/status")).toEqual(["disabled"])
    const after = fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLElement>
    expect(after[1].getAttribute("aria-pressed")).toBe("true")
    renderer.store.dispose()
  })

  it("ChoicePicker 的 filterable 只过滤显示，不动 dataModel", () => {
    const { renderer, fixture, flush } = mountSurface(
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

    expect(fixture.nativeElement.querySelectorAll('[role="radio"]')).toHaveLength(2)
    const filter = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement
    expect(filter).toBeTruthy()

    typeInto(filter, "北")
    flush()
    expect(fixture.nativeElement.querySelectorAll('[role="radio"]')).toHaveLength(1)
    expect(fixture.nativeElement.textContent).toContain("北京")
    expect(renderer.store.readData("main", "/city")).toEqual([])
    renderer.store.dispose()
  })

  it("Slider 的 steps 是离散份数，越界值被夹在区间内", () => {
    const { renderer, fixture } = mountSurface(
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

    const thumb = fixture.nativeElement.querySelector('[data-slot="slider-thumb"]') as HTMLElement
    const range = thumb.querySelector("input") as HTMLInputElement
    expect(range.value).toBe("100")
    expect(range.getAttribute("max")).toBe("100")
    expect(range.getAttribute("step")).toBe("50")
    renderer.store.dispose()
  })

  it("DateTimeInput 按 enableDate / enableTime 选部件", () => {
    const { renderer, fixture } = mountSurface([
      { id: "root", component: "Column", children: ["day", "clock"] },
      { id: "day", component: "DateTimeInput", label: "日期", value: { "@path": "/day" }, enableDate: true },
      { id: "clock", component: "DateTimeInput", label: "时间", value: { "@path": "/clock" }, enableTime: true },
    ])

    const modes = [...fixture.nativeElement.querySelectorAll("[data-a2ui-mode]")].map((element: Element) =>
      element.getAttribute("data-a2ui-mode"),
    )
    expect(modes).toEqual(["date", "time"])
    renderer.store.dispose()
  })
})
