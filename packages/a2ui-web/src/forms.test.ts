import { afterEach, describe, expect, it } from "vitest"
import { click, destroySurface, flush, mountSurface, typeInto } from "./test-helpers"

afterEach(() => {
  document.body.replaceChildren()
})

describe("表单组件", () => {
  it("TextField 双向：键入写回 dataModel，updateDataModel 回读", async () => {
    const mounted = mountSurface(
      [{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }],
      { name: "Ada" },
    )
    await flush()

    const input = mounted.target.querySelector('[data-a2ui-component="TextField"] input') as HTMLInputElement
    expect(input.value).toBe("Ada")
    expect(mounted.target.textContent).toContain("Name")

    typeInto(input, "Grace")
    expect(mounted.a2ui.store.readData("main", "/name")).toBe("Grace")

    mounted.a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Lin" } }])
    await flush()
    expect(input.value).toBe("Lin")

    destroySurface(mounted)
  })

  it("TextField 的 variant 落到不同上游部件", async () => {
    const mounted = mountSurface(
      [
        { id: "root", component: "Column", children: ["long", "num", "secret"] },
        { id: "long", component: "TextField", label: "Bio", value: { "@path": "/bio" }, variant: "longText" },
        { id: "num", component: "TextField", label: "Age", value: { "@path": "/age" }, variant: "number" },
        { id: "secret", component: "TextField", label: "PIN", value: { "@path": "/pin" }, variant: "obscured" },
      ],
      { bio: "hi", age: "2", pin: "1234" },
    )
    await flush()

    const textarea = mounted.target.querySelector("ui-textarea textarea") as HTMLTextAreaElement
    expect(textarea.value).toBe("hi")

    const number = mounted.target.querySelector("ui-number-input") as HTMLElement
    expect(number).toBeTruthy()
    expect(mounted.target.querySelector("ui-number-input-control input")).toBeTruthy()

    const secret = mounted.target.querySelector("ui-password-input input") as HTMLInputElement
    expect(secret.getAttribute("type")).toBe("password")
    // 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则。
    expect(secret.hasAttribute("data-agent-secret")).toBe(true)
    expect(secret.value).toBe("1234")

    destroySurface(mounted)
  })

  it("@checks 失败时数字框与日期框也拿到红边（底座没写全的两处）", async () => {
    const fails = (path: string, message: string, args: Record<string, unknown>) => ({
      condition: { "@call": "length", args: { value: { "@path": path }, ...args } },
      message,
    })
    const mounted = mountSurface(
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
    await flush()

    // 数字框在底座里没有 [data-invalid] 分支，必填只红提示文字。
    const number = mounted.target.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(number.style.borderColor).toContain("--a2ui-invalid-border")

    // 日期框的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉；这里换淡红环。
    const date = mounted.target.querySelector('[data-slot="date-input"]') as HTMLElement
    expect(date.style.outlineColor).toContain("color-mix(in oklab")

    // 校验通过后内联样式要撤掉，边框回到底座。
    mounted.a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/amount", value: "1234" } }])
    await flush()
    const cleared = mounted.target.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(cleared.style.borderColor).toBe("")
    destroySurface(mounted)
  })

  it("空字段开局不红：用户写一次才显示校验提示", async () => {
    const mounted = mountSurface(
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
    await flush()

    // 刚生成的表单：没碰过、没内容 → 不红、不出文案。
    const field = mounted.target.querySelector('[data-a2ui-component="TextField"]') as HTMLElement & {
      invalid?: boolean
    }
    const input = field.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(field.textContent).not.toContain("请填写金额")
    expect(field.invalid).not.toBe(true)

    // 输入一次再清空：用户碰过这个字段，提示才出来。
    typeInto(input, "1")
    await flush()
    typeInto(input, "")
    await flush()
    expect(field.textContent).toContain("请填写金额")
    expect(field.invalid).toBe(true)
    destroySurface(mounted)
  })

  it("@checks 失败时 FieldError 出文案，改值后消失", async () => {
    const mounted = mountSurface(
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
    await flush()

    const field = mounted.target.querySelector('[data-a2ui-component="TextField"]') as HTMLElement & {
      invalid?: boolean
    }
    const input = field.querySelector("input") as HTMLInputElement
    expect(field.textContent).toContain("太短了")
    expect(field.invalid).toBe(true)
    expect(input.getAttribute("aria-invalid")).toBe("true")

    typeInto(input, "abc")
    await flush()
    expect(field.textContent).not.toContain("太短了")

    destroySurface(mounted)
  })

  it("CheckBox 勾选写回布尔值，外部更新回读", async () => {
    const mounted = mountSurface(
      [{ id: "root", component: "CheckBox", label: "订阅", value: { "@path": "/subscribed" } }],
      { subscribed: false },
    )
    await flush()

    const checkbox = mounted.target.querySelector('[data-a2ui-component="CheckBox"] ui-checkbox') as HTMLElement
    expect(checkbox.getAttribute("aria-checked")).toBe("false")

    click(checkbox)
    expect(mounted.a2ui.store.readData("main", "/subscribed")).toBe(true)
    await flush()
    expect(checkbox.getAttribute("aria-checked")).toBe("true")

    mounted.a2ui.process([
      { version: "1.0", updateDataModel: { surfaceId: "main", path: "/subscribed", value: false } },
    ])
    await flush()
    expect(checkbox.getAttribute("aria-checked")).toBe("false")

    destroySurface(mounted)
  })

  it("ChoicePicker 单选写回单元素数组，多选写回字符串数组", async () => {
    const options = [
      { label: "月付", value: "monthly" },
      { label: "年付", value: "yearly" },
    ]
    const mounted = mountSurface(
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
    await flush()

    const radios = mounted.target.querySelectorAll("ui-radio")
    expect(radios).toHaveLength(2)
    click(radios[1])
    expect(mounted.a2ui.store.readData("main", "/plan")).toEqual(["yearly"])

    const boxes = mounted.target.querySelectorAll("ui-checkbox")
    expect(boxes).toHaveLength(2)
    click(boxes[0])
    expect(mounted.a2ui.store.readData("main", "/addons")).toEqual(["monthly"])

    destroySurface(mounted)
  })

  it("ChoicePicker 的 filterable 只过滤显示，不动 dataModel", async () => {
    const mounted = mountSurface(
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
    await flush()

    expect(mounted.target.querySelectorAll("ui-radio")).toHaveLength(2)
    const filter = mounted.target.querySelector('input[type="search"]') as HTMLInputElement
    expect(filter).toBeTruthy()

    typeInto(filter, "北")
    await flush()
    expect(mounted.target.querySelectorAll("ui-radio")).toHaveLength(1)
    expect(mounted.target.textContent).toContain("北京")
    expect(mounted.a2ui.store.readData("main", "/city")).toEqual([])

    destroySurface(mounted)
  })

  it("Slider 的 steps 是离散份数，越界值被夹在区间内", async () => {
    const mounted = mountSurface(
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
    await flush()

    const slider = mounted.target.querySelector('[data-a2ui-component="Slider"] ui-slider') as HTMLElement & {
      value: number
    }
    const range = slider.querySelector("input[type='range']") as HTMLInputElement
    expect(range).toBeTruthy()
    expect(slider.value).toBe(100)
    expect(range.getAttribute("max")).toBe("100")
    expect(range.getAttribute("step")).toBe("50")

    // 拖动/键入原生 range 才是上游 `valuechange` 的来源。
    typeInto(range, "50")
    expect(mounted.a2ui.store.readData("main", "/volume")).toBe(50)

    destroySurface(mounted)
  })

  it("DateTimeInput 按 enableDate / enableTime 选部件，并写回 ISO 值", async () => {
    const mounted = mountSurface(
      [
        { id: "root", component: "Column", children: ["day", "clock"] },
        { id: "day", component: "DateTimeInput", label: "日期", value: { "@path": "/day" }, enableDate: true },
        { id: "clock", component: "DateTimeInput", label: "时间", value: { "@path": "/clock" }, enableTime: true },
      ],
      { day: "2026-12-18", clock: "14:30" },
    )
    await flush()

    const modes = [...mounted.target.querySelectorAll("[data-a2ui-mode]")].map((element) =>
      element.getAttribute("data-a2ui-mode"),
    )
    expect(modes).toEqual(["date", "time"])

    const date = mounted.target.querySelector("ui-date-input") as HTMLElement & { value: string | null }
    expect(date.value).toBe("2026-12-18")
    const time = mounted.target.querySelector("ui-time-input") as HTMLElement & { value: string | null }
    expect(time.value).toBe("14:30")

    // 上游的变更事件统一是 `valuechange` + `detail.value`。
    date.dispatchEvent(new CustomEvent("valuechange", { detail: { value: "2026-12-20" }, bubbles: true }))
    expect(mounted.a2ui.store.readData("main", "/day")).toBe("2026-12-20")

    destroySurface(mounted)
  })
})
