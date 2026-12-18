# Changelog

## 0.1.0-beta.3

- 五个字段组件的红边与错误文字改成「写过才显示」：`@checks` 的结果先过 core 的
  `revealOf(validation, touched, value)` —— 用户没往这个字段写过值、agent 也没预填内容时，空表单
  开局不再整屏红；用户一输入就置 `touched`，之后清空照常提示（agent 预填了非空但不合法的值也照常
  提示）。节点视图新增 `touched` / `invalid` / `message` 三个派生字段，组件只读这三个，不再自己
  把 `errors[0]` 塞进 `FieldError`
- `@checks` 失败时，数字框与日期 / 时间 / 密码框也拿到红边：底座的 `number-input-control` 没有
  `[data-invalid]` 分支（必填只红提示文字），日期 / 时间 / 密码这类「盒子包零件」的控件有红边、
  但聚焦时固定画 `outline: 4px solid var(--ui-ring)`，4px 实心灰环把 1px 红边淹掉。改用 core 的
  `invalidFieldStyle()` 补一次（红边 + 20% 红的聚焦环，颜色留 `--a2ui-invalid-border`），
  校验通过后撤掉内联样式
- 排版默认值改由 core 提供：`Row` / `Column` / `List` 的间距（`--a2ui-gap`，默认 12px）、`Card`
  的内边距与描边（`--a2ui-card-*`）。协议没有这些字段，以前行与行、字段与卡片边界全都紧贴
- 五个字段组件（`TextField` / `CheckBox` / `ChoicePicker` / `DateTimeInput` / `Slider`）的错误
  提示改成常驻占位槽：没有错误时也占一行正文高，`@checks` 提示出现或消失只换文本，字段高度与
  `align: "center"` 的行都不再重排
- 跟随 `@ui-sdk-a2ui/core` 0.1.0-beta.3：`@a2ui/web_core` 升到 0.18，本包渲染代码无需改动
- 公开导出 `defineCatalog` / `catalogFromRegistry` / `assertCatalogMatchesRegistry`、
  `A2uiCatalog*` 类型与 `ComponentNode`：写自定义组件与自定义 catalog 不必再直接依赖 core
  （自定义组件仍然只收一个 `node` 属性，用 `useA2uiNode` 读属性、`ComponentHost` 递归子树）
- 新增自定义 catalog 接线测试：按自定义 `catalogId` 渲染注册表里的自建组件，以及 `schema`
  经 `catalogFromRegistry` 还原后与注册表双向自检
- 新增 `contract.test.ts`：本包读的属性与 core 的 `componentContract` 双向比对，
  上游 basic catalog 新增属性、或本包漏接一个属性都会在测试里点名

## 0.1.0-beta.2

- 新增宿主渲染钩子（非协议）：`createA2ui({ renderText, renderMediaFallback })`。`Text` 可以交给
  宿主渲染（典型是 Markdown），`Image` / `Video` / `AudioPlayer` 的加载中与失败态可以替换；
  原生元素保留在 DOM 里只 `hidden`，否则收不到 `load` / `loadedmetadata` / `error`
- 修复 `obscured` 变体的 `autoComplete` 没传到上游 `PasswordInput`：模板里写成 `autocomplete`
  只会落到根节点属性，必须用 `auto-complete`。`0.1.0-beta.1` 不含此修复，自本版生效
- 值转换与布局改由 `@ui-sdk-a2ui/core` 提供：删除 `src/inputs.ts`，`src/layout.ts` 只剩
  kebab-case → camelCase 的转接
- 渲染器能力协商可用：`store.getRendererCapabilities()` / `getRendererDataModel()` /
  `addCatalog()`
- 依赖：`@ui-sdk/vue` / `@ui-sdk/core` 升到 `0.1.0-beta.25`（peer 范围 `>=0.1.0-beta.25 <0.2`）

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
