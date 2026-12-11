# Changelog

## Unreleased

- 修复 `obscured` 变体的 `autoComplete` 没传到上游 `PasswordInput`：模板里写成 `autocomplete` 只会落到根节点属性，
  必须用 `auto-complete` 才能匹配到 prop（`0.1.0-beta.1` 不含此修复，随下一个版本发出）

## 0.1.0-beta.1

首个 beta。包名 `@ui-sdk-a2ui/vue`，协议层是 `@ui-sdk-a2ui/core`。
把 A2UI 1.0 的声明式 JSON 渲染成 `@ui-sdk/vue` 部件。

- `createA2ui({ catalogs, onAction, onOutbound, onError })` → `{ store, registry, install, process, processAsync, mount }`
- `<A2uiSurface>`：消费 `createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`
- 18 个 basic 组件（Text / Button / TextField / CheckBox / ChoicePicker / Slider / DateTimeInput /
  Row / Column / List / Card / Tabs / Modal / Divider / Image / Icon / Video / AudioPlayer）
- 三种 `Dynamic*` 绑定、`ChildList` 模板、`@checks` 校验、`@accessibility` 无障碍属性
- agent bridge：落在 ui-sdk 原语上的控件自动进 `snapshot()`，`act` 写回 dataModel
- 双向 RPC：`callAgentFunction` / `rendererFunctionResponse` / `error` 走 `onOutbound`，
  `toWireMessage()` 转 1.0 信封；`processAsync()` 等 `callRendererFunction` 跑完
- 组件内文字默认继承前景色（按钮 `data-a2ui-part="label"`），宿主不必为深底按钮单独写颜色规则
