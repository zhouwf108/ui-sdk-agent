import { describe, expect, it } from "vitest"
import { CONTRACT_COMMON_PROPS, assertComponentContract, componentContract } from "./contract"

/**
 * 契约表本身的测试：表要跟解析后的 basic catalog 对得上，
 * 而自检函数要在三类漂移上点名（漏声明 / 多声明 / 把通用属性也声明进来）。
 */

const NAMES = Object.keys(componentContract)

/** 一份「正确」的声明：只写非通用属性。各适配器那份就是照这个形状写的。 */
function correctDeclaration(): Record<string, string[]> {
  const common = new Set(CONTRACT_COMMON_PROPS)
  const table: Record<string, string[]> = {}
  for (const [name, contract] of Object.entries(componentContract)) {
    table[name] = contract.props.filter((prop) => !common.has(prop))
  }
  return table
}

describe("七端契约表", () => {
  it("覆盖 basic catalog 的 18 个组件，名字与 catalog 一致", () => {
    expect(NAMES.sort()).toEqual(
      [
        "Text",
        "Image",
        "Icon",
        "Video",
        "AudioPlayer",
        "Row",
        "Column",
        "List",
        "Card",
        "Tabs",
        "Modal",
        "Divider",
        "Button",
        "TextField",
        "CheckBox",
        "ChoicePicker",
        "Slider",
        "DateTimeInput",
      ].sort(),
    )
  })

  it("属性从 allOf / $ref 展开，不是只看顶层 properties", () => {
    // Button 的 variant/action/child 埋在 allOf 的第二段里，@checks 来自 Checkable 的 $ref
    expect(componentContract.Button.props).toEqual(["@checks", "action", "child", "variant", "weight"])
    expect(componentContract.TextField.props).toEqual(["@checks", "label", "placeholder", "value", "variant", "weight"])
    expect(componentContract.TextField.required).toEqual(["label", "value"])
  })

  it("枚举取值来自 schema，不是适配器各写一份", () => {
    expect(componentContract.Text.enums).toEqual({ variant: ["body", "caption"] })
    expect(componentContract.Button.enums.variant).toEqual(["borderless", "default", "primary"])
    expect(componentContract.Image.enums.fit).toEqual(["contain", "cover", "fill", "none", "scaleDown"])
    // Icon 的 name 是 59 个内置图标名，改图标集会在这里体现
    expect(componentContract.Icon.enums.name?.length).toBeGreaterThan(50)
  })

  it("正确的声明通过自检", () => {
    expect(() => assertComponentContract("测试适配器", correctDeclaration(), NAMES)).not.toThrow()
  })

  it("漏声明一个属性会被点名", () => {
    const mapped = correctDeclaration()
    mapped.Slider = mapped.Slider.filter((prop) => prop !== "steps")
    expect(() => assertComponentContract("测试适配器", mapped, NAMES)).toThrow(/Slider：catalog 声明了 steps/)
  })

  it("多声明一个 catalog 没有的属性会被点名", () => {
    const mapped = correctDeclaration()
    mapped.Text = [...mapped.Text, "textAlign"]
    expect(() => assertComponentContract("测试适配器", mapped, NAMES)).toThrow(/Text：适配器声明了 textAlign/)
  })

  it("把通用属性当自己的一起声明会被点名", () => {
    const mapped = correctDeclaration()
    mapped.Card = [...mapped.Card, "child"]
    expect(() => assertComponentContract("测试适配器", mapped, NAMES)).toThrow(/Card：child 是通用属性/)
  })

  it("组件集合对不上会被点名", () => {
    const mapped = correctDeclaration()
    delete mapped.Divider
    expect(() => assertComponentContract("测试适配器", mapped, NAMES.filter((name) => name !== "Divider"))).toThrow(
      /适配器没有这些组件：Divider/,
    )
    expect(() =>
      assertComponentContract("测试适配器", mapped, [...NAMES, "Timeline"]),
    ).toThrow(/catalog 里没有这些组件：Timeline/)
  })
})
