import { describe, expect, it } from "vitest"
import { flush } from "solid-js"
import type { A2uiMessage } from "@ui-sdk-a2ui/core"
import { fire, mountSurface, process } from "./test-utils"

describe("表单组件", () => {
  it("TextField 双向：输入写回 dataModel，updateDataModel 回读", () => {
    const mounted = mountSurface([{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }], {
      name: "Ada",
    })

    const input = mounted.host.querySelector("input") as HTMLInputElement
    expect(input.value).toBe("Ada")
    expect(mounted.host.textContent).toContain("Name")

    input.value = "Grace"
    fire(input, "input")
    expect(mounted.a2ui.store.readData("main", "/name")).toBe("Grace")

    process(mounted.a2ui, [
      { version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Lin" } },
    ] as A2uiMessage[])
    flush()
    expect(input.value).toBe("Lin")
    mounted.unmount()
  })

  it("TextField 的 variant 落到不同部件", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["long", "num", "secret"] },
      { id: "long", component: "TextField", label: "Bio", value: { "@path": "/bio" }, variant: "longText" },
      { id: "num", component: "TextField", label: "Age", value: { "@path": "/age" }, variant: "number" },
      { id: "secret", component: "TextField", label: "PIN", value: { "@path": "/pin" }, variant: "obscured" },
    ])

    expect(mounted.host.querySelector("textarea")).toBeTruthy()
    const secret = mounted.host.querySelector('input[type="password"]') as HTMLElement
    expect(secret).toBeTruthy()
    // 密码框本身就是 agent bridge 的 secret；显式标记让自定义部件也守同一条规则
    expect(secret.hasAttribute("data-agent-secret")).toBe(true)
    mounted.unmount()
  })

  it("@checks 失败时数字框与日期框也拿到红边（底座没写全的两处）", () => {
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

    // 数字框在底座里没有 [data-invalid] 分支，必填只红提示文字。
    const number = mounted.host.querySelector('[data-slot="number-input-control"]') as HTMLElement
    expect(number.style.borderColor).toContain("--a2ui-invalid-border")

    // 日期框的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉；这里换淡红环。
    const date = mounted.host.querySelector('[data-slot="date-input"]') as HTMLElement
    expect(date.style.outlineColor).toContain("color-mix(in oklab")
    mounted.unmount()
  })

  it("空字段开局不红：用户写一次才显示校验提示", () => {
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

    // 刚生成的表单：没碰过、没内容 → 不红、不出文案。
    const input = mounted.host.querySelector('[data-slot="input"]') as HTMLInputElement
    expect(mounted.host.textContent).not.toContain("请填写金额")
    expect(input.getAttribute("aria-invalid")).not.toBe("true")

    // 输入一次再清空：用户碰过这个字段，提示才出来。
    input.value = "1"
    fire(input, "input")
    input.value = ""
    fire(input, "input")
    expect(mounted.host.textContent).toContain("请填写金额")
    expect(input.getAttribute("aria-invalid")).toBe("true")
    mounted.unmount()
  })

  it("@checks 失败时 FieldError 出文案，改值后消失", () => {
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

    expect(mounted.host.textContent).toContain("太短了")
    const input = mounted.host.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-invalid")).toBe("true")

    input.value = "abc"
    fire(input, "input")
    expect(mounted.host.textContent).not.toContain("太短了")
    mounted.unmount()
  })

  it("CheckBox 勾选写回布尔值", () => {
    const mounted = mountSurface(
      [{ id: "root", component: "CheckBox", label: "订阅", value: { "@path": "/subscribed" } }],
      { subscribed: false },
    )

    const box = mounted.host.querySelector('[role="checkbox"]') as HTMLElement
    expect(box.getAttribute("aria-checked")).toBe("false")
    fire(box, "click")

    expect(mounted.a2ui.store.readData("main", "/subscribed")).toBe(true)
    expect(
      (mounted.host.querySelector('[role="checkbox"]') as HTMLElement).getAttribute("aria-checked"),
    ).toBe("true")
    mounted.unmount()
  })

  it("ChoicePicker 单选写回单元素数组，多选写回字符串数组", () => {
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

    const radios = mounted.host.querySelectorAll('[role="radio"]')
    expect(radios).toHaveLength(2)
    fire(radios[1], "click")
    expect(mounted.a2ui.store.readData("main", "/plan")).toEqual(["yearly"])

    // 多选组里的复选框；这里没有单独的 CheckBox 组件，角色不会串
    const boxes = mounted.host.querySelectorAll('[role="checkbox"]')
    expect(boxes).toHaveLength(2)
    fire(boxes[0], "click")
    expect(mounted.a2ui.store.readData("main", "/addons")).toEqual(["monthly"])
    mounted.unmount()
  })

  it("ChoicePicker 的 chips 用底座的 ToggleGroup，按下写回 dataModel", () => {
    const mounted = mountSurface(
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
    const group = mounted.host.querySelector('[role="group"]') as HTMLElement
    expect(group.getAttribute("data-slot")).toBe("toggle-group")
    expect(group.style.flexWrap).toBe("wrap")

    const chips = mounted.host.querySelectorAll("button")
    expect(chips).toHaveLength(2)
    expect(chips[0].getAttribute("aria-pressed")).toBe("false")
    fire(chips[1], "click")

    expect(mounted.a2ui.store.readData("main", "/status")).toEqual(["disabled"])
    expect(mounted.host.querySelectorAll("button")[1].getAttribute("aria-pressed")).toBe("true")
    mounted.unmount()
  })

  it("ChoicePicker 的 filterable 只过滤显示，不动 dataModel", () => {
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

    expect(mounted.host.querySelectorAll('[role="radio"]')).toHaveLength(2)
    const filter = mounted.host.querySelector('input[type="search"]') as HTMLInputElement
    expect(filter).toBeTruthy()

    filter.value = "北"
    fire(filter, "input")
    expect(mounted.host.querySelectorAll('[role="radio"]')).toHaveLength(1)
    expect(mounted.host.textContent).toContain("北京")
    expect(mounted.a2ui.store.readData("main", "/city")).toEqual([])
    mounted.unmount()
  })

  it("ChoicePicker 空选项保留占位标记", () => {
    const mounted = mountSurface([
      { id: "root", component: "ChoicePicker", options: [], value: { "@path": "/city" } },
    ])
    expect(mounted.host.querySelector("[data-a2ui-empty]")).toBeTruthy()
    mounted.unmount()
  })

  it("Slider 的 steps 是离散份数，越界值被夹在区间内", () => {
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

    const range = mounted.host.querySelector('input[type="range"]') as HTMLInputElement
    expect(range.value).toBe("100")
    expect(range.getAttribute("max")).toBe("100")
    expect(range.getAttribute("step")).toBe("50")
    mounted.unmount()
  })

  it("DateTimeInput 按 enableDate / enableTime 选部件", () => {
    const mounted = mountSurface([
      { id: "root", component: "Column", children: ["day", "clock"] },
      { id: "day", component: "DateTimeInput", label: "日期", value: { "@path": "/day" }, enableDate: true },
      { id: "clock", component: "DateTimeInput", label: "时间", value: { "@path": "/clock" }, enableTime: true },
    ])

    const modes = [...mounted.host.querySelectorAll("[data-a2ui-mode]")].map((element) =>
      element.getAttribute("data-a2ui-mode"),
    )
    expect(modes).toEqual(["date", "time"])
    mounted.unmount()
  })
})
