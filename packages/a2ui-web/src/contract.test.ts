import { describe, expect, it } from "vitest"
import { assertComponentContract } from "@ui-sdk-a2ui/core"
import { builtinComponents } from "./components/index"

/**
 * B3-lite：Web Components 端读哪些属性，必须与 basic catalog 的契约表一一对应。
 *
 * 表只写组件实现里真正处理的那一层：`weight` / `child` / `children` / `align` /
 * `justify` / `direction` / `@checks` 由 core 的 helper 统一处理，不在这里。
 * Row / Column / List / Card 是空数组 —— 它们的属性全部是通用属性。
 *
 * 抓的是「漏接一个属性 / 拼错名字 / 上游 basic catalog 新增属性」；
 * 抓不到「接上了但映射错」，那是 B3-full 的 golden 比对，
 * 也抓不到纯视觉差异（颜色、聚焦描边在 `@ui-sdk/web` 的 `web.css` 里）。
 */
const mappedProps: Readonly<Record<string, readonly string[]>> = {
  Text: ["text", "variant"],
  Image: ["url", "description", "fit", "variant"],
  Icon: ["name"],
  Video: ["url", "posterUrl"],
  AudioPlayer: ["url", "description"],
  Row: [],
  Column: [],
  List: [],
  Card: [],
  Tabs: ["tabs"],
  Modal: ["trigger", "content"],
  Divider: ["axis"],
  Button: ["variant", "action"],
  TextField: ["label", "value", "placeholder", "variant"],
  CheckBox: ["label", "value"],
  ChoicePicker: ["label", "variant", "options", "value", "displayStyle", "filterable"],
  Slider: ["label", "min", "max", "value", "steps"],
  DateTimeInput: ["value", "enableDate", "enableTime", "min", "max", "label"],
}

describe("Web Components 端与 basic catalog 的属性契约", () => {
  it("18 个组件的属性映射都声明齐了", () => {
    const names = builtinComponents.map((definition) => definition.name)
    expect(() => assertComponentContract("a2ui-web", mappedProps, names)).not.toThrow()
  })
})
