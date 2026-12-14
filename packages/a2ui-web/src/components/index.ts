import { defineA2uiComponent } from "@ui-sdk-a2ui/core"
import type { A2uiComponentDefinition } from "@ui-sdk-a2ui/core"
import { A2uiAudioPlayer } from "./A2uiAudioPlayer"
import { A2uiButton } from "./A2uiButton"
import { A2uiCard } from "./A2uiCard"
import { A2uiCheckBox } from "./A2uiCheckBox"
import { A2uiChoicePicker } from "./A2uiChoicePicker"
import { A2uiColumn } from "./A2uiColumn"
import { A2uiDateTimeInput } from "./A2uiDateTimeInput"
import { A2uiDivider } from "./A2uiDivider"
import { A2uiIcon } from "./A2uiIcon"
import { A2uiImage } from "./A2uiImage"
import { A2uiList } from "./A2uiList"
import { A2uiModal } from "./A2uiModal"
import { A2uiRow } from "./A2uiRow"
import { A2uiSlider } from "./A2uiSlider"
import { A2uiTabs } from "./A2uiTabs"
import { A2uiText } from "./A2uiText"
import { A2uiTextField } from "./A2uiTextField"
import { A2uiVideo } from "./A2uiVideo"

/**
 * basic catalog 的全部 18 个组件（DOM 实现）。
 *
 * 注册表里的 `component` 是 `(ctx: A2uiComponentContext) => Element`：
 * 一个**同步创建并返回已有 DOM 元素**的渲染函数，由 `ComponentHost` 调用。
 * 注册表里没有的名字在 `ComponentHost` 里按 `state: "unknown-type"` 处理：
 * 不渲染，但保留占位，不会让兄弟节点一起失败。
 */
export const builtinComponents: readonly A2uiComponentDefinition[] = [
  defineA2uiComponent({
    name: "Text",
    component: A2uiText,
    description: "Plain text; typography belongs to the host.",
  }),
  defineA2uiComponent({
    name: "Image",
    component: A2uiImage,
    description: "Native img with a scheme allowlist and alt text.",
  }),
  defineA2uiComponent({
    name: "Icon",
    component: A2uiIcon,
    description: "Inline SVG from the 59-name enum, or an agent-supplied svgPath.",
  }),
  defineA2uiComponent({
    name: "Video",
    component: A2uiVideo,
    description: "Native video with a scheme allowlist for src and poster.",
  }),
  defineA2uiComponent({
    name: "AudioPlayer",
    component: A2uiAudioPlayer,
    description: "Native audio with its description as the accessible name.",
  }),
  defineA2uiComponent({
    name: "Row",
    component: A2uiRow,
    description: "Horizontal flex layout.",
  }),
  defineA2uiComponent({
    name: "Column",
    component: A2uiColumn,
    description: "Vertical flex layout.",
  }),
  defineA2uiComponent({
    name: "List",
    component: A2uiList,
    description: "Scrollable list; supports ChildList templates.",
  }),
  defineA2uiComponent({
    name: "Card",
    component: A2uiCard,
    description: "Single-child grouping container.",
  }),
  defineA2uiComponent({
    name: "Tabs",
    component: A2uiTabs,
    description: "ui-sdk Tabs over tabs[]; the selected tab is view state, not data.",
  }),
  defineA2uiComponent({
    name: "Modal",
    component: A2uiModal,
    description: "ui-sdk Dialog; the trigger opens it, the content is the dialog body.",
  }),
  defineA2uiComponent({
    name: "Divider",
    component: A2uiDivider,
    description: "ui-sdk Separator.",
  }),
  defineA2uiComponent({
    name: "Button",
    component: A2uiButton,
    description: "ui-sdk Button driven by an A2UI action.",
  }),
  defineA2uiComponent({
    name: "TextField",
    component: A2uiTextField,
    description: "Field + Input / Textarea / NumberInput / PasswordInput.",
  }),
  defineA2uiComponent({
    name: "CheckBox",
    component: A2uiCheckBox,
    description: "Field + Checkbox; writes a DynamicBoolean back to the data model.",
  }),
  defineA2uiComponent({
    name: "ChoicePicker",
    component: A2uiChoicePicker,
    description: "RadioGroup or CheckboxGroup over options; writes a string list.",
  }),
  defineA2uiComponent({
    name: "Slider",
    component: A2uiSlider,
    description: "ui-sdk Slider; steps are divisions, not a step size.",
  }),
  defineA2uiComponent({
    name: "DateTimeInput",
    component: A2uiDateTimeInput,
    description: "DateInput or TimeInput over one ISO 8601 value.",
  }),
]

export {
  A2uiAudioPlayer,
  A2uiButton,
  A2uiCard,
  A2uiCheckBox,
  A2uiChoicePicker,
  A2uiColumn,
  A2uiDateTimeInput,
  A2uiDivider,
  A2uiIcon,
  A2uiImage,
  A2uiList,
  A2uiModal,
  A2uiRow,
  A2uiSlider,
  A2uiTabs,
  A2uiText,
  A2uiTextField,
  A2uiVideo,
}
