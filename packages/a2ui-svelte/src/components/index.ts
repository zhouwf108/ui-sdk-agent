import { defineA2uiComponent } from "@ui-sdk-a2ui/core"
import type { A2uiComponentDefinition } from "@ui-sdk-a2ui/core"
import A2uiAudioPlayer from "./A2uiAudioPlayer.svelte"
import A2uiButton from "./A2uiButton.svelte"
import A2uiCard from "./A2uiCard.svelte"
import A2uiCheckBox from "./A2uiCheckBox.svelte"
import A2uiChoicePicker from "./A2uiChoicePicker.svelte"
import A2uiColumn from "./A2uiColumn.svelte"
import A2uiDateTimeInput from "./A2uiDateTimeInput.svelte"
import A2uiDivider from "./A2uiDivider.svelte"
import A2uiIcon from "./A2uiIcon.svelte"
import A2uiImage from "./A2uiImage.svelte"
import A2uiList from "./A2uiList.svelte"
import A2uiModal from "./A2uiModal.svelte"
import A2uiRow from "./A2uiRow.svelte"
import A2uiSlider from "./A2uiSlider.svelte"
import A2uiTabs from "./A2uiTabs.svelte"
import A2uiText from "./A2uiText.svelte"
import A2uiTextField from "./A2uiTextField.svelte"
import A2uiVideo from "./A2uiVideo.svelte"

/**
 * basic catalog 的全部 18 个组件（Svelte 实现）。
 *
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
