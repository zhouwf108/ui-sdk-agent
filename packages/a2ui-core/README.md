# @ui-sdk-a2ui/core

> 社区包，非 `@ui-sdk`（vercel-labs/ui）官方发布。

**简体中文** · [English](./README.en.md)

A2UI 1.0 的**框架无关核心层**：[`@ui-sdk-a2ui/vue`](https://www.npmjs.com/package/@ui-sdk-a2ui/vue)
的协议实现住在这里，React / Svelte 适配器将来共用同一份。

它做的事：解析 A2UI 消息、维护 surface 与 dataModel、求值 `Dynamic*` 绑定、跑 `@checks`、
派发 action、承载 catalog 与双向 RPC。它**不碰任何框架**，也不渲染任何 DOM ——
组件模板在适配器包里。

```bash
npm install @ui-sdk-a2ui/core
```

给 LLM / agent 用的精简 API 说明见 [`docs/llms.txt`](./docs/llms.txt)。

## 入口

| 导入 | 内容 |
| --- | --- |
| `@ui-sdk-a2ui/core` | `A2uiSurfaceStore`、`ComponentRegistry`、绑定与校验工具、`toWireMessage()`、`A2uiRenderError`、`STACK_GAP` / `cardStyle()` / `errorSlotStyle()` / `buttonStyle()` / `captionStyle()` / `imageVariantStyle()` / `videoStyle()` / `chipsGroupStyle()` / `chipStyle()`（最小几何默认值） |
| `@ui-sdk-a2ui/core/catalog` | `createUiSdkCatalog()`、`uiSdkCatalog`、`uiSdkCatalogJson()`、`UI_SDK_CATALOG_ID` |
| `@ui-sdk-a2ui/core/catalog.json` | basic catalog 的 JSON 文档，给 agent 侧直接加载 |

## 用法（不经过任何 UI 框架）

```ts
import { A2uiSurfaceStore, toWireMessage } from "@ui-sdk-a2ui/core"

const store = new A2uiSurfaceStore({
  onOutbound: (message) => socket.send(JSON.stringify(toWireMessage(message))),
  onError: (issue) => console.warn(issue.code, issue.message),
})

store.process([
  { version: "1.0", createSurface: { surfaceId: "main", catalogId: "https://a2ui.org/specification/v1_0/catalog.json" } },
  { version: "1.0", updateComponents: { surfaceId: "main", components: [/* … */] } },
])

const root = store.getRoot("main")
console.log(store.readData("main", "/name"))
```

适配器负责把 surface 的变更桥到自己的响应式系统（Vue 用 `effect` + `shallowRef`）。

## 接流式 agent

`updateComponents` / `updateDataModel` 在协议里是"会增长"的消息：agent 端的解析器会让它们
随模型吐字一帧一帧变长。中间态必然是不完整的 —— 先生成的 `root` 会引用还没生成的子组件，
改结构时也会把旧组件留在原处（协议没有任何消息能删除单个组件）。

默认每条消息都按整树严格校验，这种中间帧会被整帧拒绝，界面要等到最后一条才出现。接流式
agent 时打开 `deferTopology`，并在 agent 那一块闭合时调 `checkTopology()`：

```ts
const store = new A2uiSurfaceStore({ deferTopology: true, onError: (issue) => report(issue) })

// 每收到一帧就投递：updateComponents / updateDataModel 按"进行中"的规则应用
store.process(message)

// 块闭合（或一轮结束）时复检一次
store.checkTopology(done.surfaces)
```

两步的规则与官方 `@a2ui/agent` 的 `RendererState` 一致：

| 阶段 | 悬空引用 | 缺根 | 新增组件不可达 | 未知组件 |
| --- | --- | --- | --- | --- |
| 投递（`deferTopology`） | 放行，渲染成占位 | 放行 | 放行 | **拒绝** |
| `checkTopology()` | **报错** | **报错** | **报错** | — |

`createSurface` 是原子的（重复创建即报错），所以即使打开了 `deferTopology` 也按整树严格
校验。被父节点重写后留在原处的**旧组件**不算错：`checkTopology()` 只查自上次检查以来
新增或替换的组件是否可达。失败报到 `onError`，不回滚 —— 消息已经到达渲染器了。

## 能力协商

渲染器 → agent 的方向只有这两条只读接口。协议没有入站的"请报能力"消息，握手由宿主
用自己的传输发出去：

```ts
const capabilities = store.getRendererCapabilities({ includeInlineCatalogs: true })
// { "1.0": { supportedCatalogIds: [...], inlineCatalogs?: [...] } }

const snapshot = store.getRendererDataModel() // 只有 sendDataModel 为真的 surface 才有
```

- `versions` 默认 `["1.0"]`：本包只实现 1.0，别的版本号不该出现在声明里。
- `includeInlineCatalogs` 把每个 catalog 的 `toJson()` 塞进声明，agent 可直接按自定义组件生成 payload。
- 运行时追加 catalog 用 `store.addCatalog(catalog)`。两条边界：已建好的 surface 仍用它创建时那批
  catalog；同一个 id 再注册会抛 `A2uiCatalogError`。要改定义就用
  `uiSdkCatalog.derive({ catalogId })` 换个 id（`derive` 不继承 instructions）。
- **catalog 里的函数名与参数名必须是 UAX #31 标识符**：`my_fn` 可以，`my-fn` / `a.b` 不行。
  `@a2ui/web_core@0.18.0` 起 `Catalog.fromJson()` 会直接拒绝后者，写自定义 catalog 时别踩。

## 自定义 catalog

18 个 basic 组件之外，业务组件用 `defineCatalog()` 声明：属性显式写成 JSON Schema，包只负责拼
协议样板（组件的 `component: { const }`、函数的 `@call` + `args` 信封），拼完交给 web_core
校验并按协议补 `$defs` 与联合类型。

```ts
import { defineCatalog } from "@ui-sdk-a2ui/core"

const hr = defineCatalog({
  id: "https://example.com/catalogs/hr.json",
  instructions: "Use CostCenterPicker for cost centers.",
  components: [
    {
      name: "CostCenterPicker",
      properties: {
        label: { type: "string" },
        value: { $ref: "common_types.json#/$defs/DynamicString" },
      },
      required: ["label"],
    },
  ],
})

store.addCatalog(hr.toCatalog()) // 渲染侧从此认这个组件
store.getRendererCapabilities({ includeInlineCatalogs: true }) // agent 侧从这里认识它
hr.toJson() // 写文件或塞进 prompt
```

四条硬规矩：

1. **不做 TS 类型 → schema 推导**。属性一律显式写 JSON Schema；`$ref` 只接受
   `common_types.json#/$defs/<name>`，本地 `#/$defs/...` 不支持（直接内联）。
2. `$ref` 由本包静态校验。原因是 web_core 对解析不到的 `$ref` **宽容**：实测写成不存在的
   def 名，`Catalog.fromJson()`、`component.schema`、`validationSchema` 乃至真渲染一遍都不报错，
   属性会静悄悄变成 any。
3. 组件名 / 函数名 / 参数名必须是 UAX #31 标识符（`my_fn`，不是 `my-fn`）。
4. 注册表与 catalog 必须一致：`catalogFromRegistry(registry, { id })` 从带 `schema` 的
   `defineA2uiComponent()` 生成 catalog（缺 schema 抛错并点名）；`assertCatalogMatchesRegistry()`
   做启动自检，两侧多一个少一个都会点名。

## 宿主渲染钩子

`Text` 的 `renderText` 与媒体的 `renderMediaFallback` **不是协议字段**：它们是宿主级开关，
agent 看不到。core 只给类型与 `mediaFallbackStateOf()`，实际渲染在各适配器里。

```ts
import type { A2uiHostHooks } from "@ui-sdk-a2ui/core"

// 每个适配器把自己的返回类型填进 TRender
type Hooks = A2uiHostHooks<unknown>
```

`state = { status: "loading" | "error", variant, description?, node }`；返回 `null` 表示这一态
不接管。渲染器不内置 Markdown，也绝不拿 `description` 猜首字母画占位图。

## 最小几何默认值

A2UI 1.0 的容器只有结构语义：`Row` / `Column` / `List` 有 `children` / `justify` / `align` /
`weight`，没有 `gap`、`padding`；`Card` 只有 `child` 与 `weight`。"行与行之间该空多少"这件事
模型无论怎么写都表达不出来，渲染方不给默认值就全部紧贴。`src/defaults.ts` 给出这份兜底，
六个适配器引用同一份，换框架不会换间距：

| 导出 | 作用 | 变量 |
| --- | --- | --- |
| `STACK_GAP` | 统一兜底间距，`calc(var(--ui-spacing, .25rem) * 3)` 即 12px | `--a2ui-gap` |
| `stackGap(kind)` | `Row` / `Column` / `List` 各取一档，缺省回退到 `STACK_GAP` | `--a2ui-row-gap`、`--a2ui-column-gap`、`--a2ui-list-gap` |
| `cardStyle()` | `Card` 的 `padding`、描边、圆角 | `--a2ui-card-padding`、`--a2ui-card-border-{width,style,color}`、`--a2ui-card-border-radius` |
| `errorSlotStyle()` | 字段错误提示槽的 `min-height`，一行正文高 | 跟随 `--ui-font-size` / `--ui-line-height` |
| `invalidFieldStyle(invalid)` | `@checks` 失败时给数字框与日期 / 时间 / 密码框补红边 + 20% 红聚焦环；`invalid` 为 `undefined` 时返回 `undefined`，不写内联样式 | `--a2ui-invalid-border` |
| `buttonStyle(variant)` | 只处理 `borderless`：无底、无框、无内边距，文字取 `--ui-primary` | `--a2ui-button-borderless-{padding,border-width,background,color}` |
| `captionStyle()` | `Text` 的 `variant: "caption"` 与媒体描述：小一号字 + 弱化色 | `--a2ui-text-caption-{font-size,color}` |
| `imageVariantStyle(variant)` | `Image` 的六个形态尺寸（icon / avatar / smallFeature / largeFeature / header）；`header` 只给高度，宽度留给宿主 | `--a2ui-image-{icon,avatar,small-feature,large-feature,header}-size` |
| `videoStyle()` | `Video` 的 `display: block` + 满宽 + 高度自适应 | `--a2ui-video-width` |
| `chipsGroupStyle()` | `ChoicePicker` 的 `chips` 容器：允许换行 + 块间留缝 | `--a2ui-choicepicker-gap` |
| `chipStyle()` | 单个 chip：解除相邻拼接、圆角回到底座 token | `--a2ui-choicepicker-chip-border-radius` |

设计原则是只给「不给就不可用」的几何，不含设计 token：底色、字体、颜色仍归宿主。每条都留
`--a2ui-*` 变量，宿主写一行就能接管或关掉（`--a2ui-gap: 0`）。兜底值锚在 `@ui-sdk/core` 的
`--ui-*` 上，接不接 `web.css` 都成立；描边颜色的兜底只在没引 `web.css` 时生效。

判据是「**部件有没有这个能力**」：`Button` 的 `default` / `primary`、`ToggleGroup` 的颜色与选中态、
`Card` 的底色，全都由 `@ui-sdk` 的部件自己决定，渲染器一个字都不写；只有协议字段写了、部件却没有
对应能力的那几处（`borderless` 无对应 `data-variant`、`caption` 无对应字号档、`Image` 的形态、
`Video` 的块级满宽、chips 的换行）才在这里补一次，六端共用。

`borderless` 因此在 `@ui-sdk/core` 里**改不动**：它的 `web.css` 只有 `data-variant="solid"` 与
`"destructive"`，没有 `ghost`。想调这一档只能改 `--a2ui-button-borderless-*`（例如
`--a2ui-button-borderless-color: var(--ui-destructive)` 让无框按钮变红）。

错误槽是**常驻**的：`@checks` 实时求值，槽不留高度时提示一出现，字段和 `align: "center"` 的行
都会跟着重排。常驻空行后只换文本，高度不变。

校验结果**不直接透给部件**，先过一道 `revealOf(validation, touched, value)`：协议里只有
`@checks` 的求值结果，没有「用户碰过没有」，而 agent 刚生成的表单里 required 字段全是空串，
求值当场失败 —— 原样透出去就是一张一出来全红、全带「请填写」的空表单。规则是两件：

- `touched`：用户在这个字段上写过值（各适配器的节点视图在 `set()` 里置位）；
- 字段本身有内容（`hasFieldContent`）：agent 预填了一个不合法但非空的值，应当立刻提示。

两者都不满足就返回 `invalid: undefined`、`message: undefined`，`valid` / `errors` 仍是原始结果。
提交级校验不在这里 —— agent 拿到 action 后自己决定（它能看到完整 dataModel）。六个适配器的
节点视图都暴露 `touched` / `invalid` / `message` 三个派生字段，字段组件只消费后两个。

校验失败的描边同理分两类：裸 `input` / `textarea` 在 `web.css` 里有完整的 `[data-invalid]` 分支
（红边 + 20% 红环），渲染器一个字都不写；`number-input-control` 没有这个分支，日期 / 时间 /
密码这类「盒子包零件」的控件虽然有红边，但聚焦时固定画 `outline: 4px solid var(--ui-ring)`，
4px 实心灰环会把 1px 红边淹掉，表现成「失焦是红的、一聚焦反而变黑」。`invalidFieldStyle()` 只给
这两类补一次，颜色留 `--a2ui-invalid-border`（默认 `--ui-destructive`），校验通过后撤掉内联样式。

`cardStyle()` / `buttonStyle()` 把描边拆成 `border-width` / `border-style` / `border-color` 三条而
不是 `border` 简写：简写里带 `var()` 时，部分 CSSOM 实现（含 jsdom 与 Chromium）会把**整条内联
样式**丢弃 —— 不是只丢掉描边，`padding`、`background` 一起没了，样式属性直接变成 `null`。写 HTML
字符串模板的适配器（Svelte / Web）尤其容易踩到。

同理，`Card` 的 `padding` 是内联样式：在宿主 CSS 里写 `[data-a2ui-component="Card"] { padding: 18px }`
**不会生效**，类选择器赢不过内联。要改就走 `--a2ui-card-padding`。

### 间距从哪改

三级回退，写哪一级都行，越靠上优先级越高：

```text
--a2ui-row-gap / --a2ui-column-gap / --a2ui-list-gap
        ↓ 没写就取
--a2ui-gap
        ↓ 再没写就取
calc(var(--ui-spacing, .25rem) * 3)      /* ui-sdk 的 4px 栅格 × 3 = 12px */
```

为什么分三档而不是只有一个 `--a2ui-gap`：一块界面里行列要的间距往往不是一个值 —— 并排的
字段要紧凑，纵向的字段组要松，列表项又走另一种节奏。官方 Lit 参考实现同样是按容器分变量的
（`--a2ui-row-gap` / `--a2ui-column-gap` / `--a2ui-list-gap`，默认 16px、竖向列表 8px）。

**只能走变量，不能写 `[data-a2ui-component="Row"] { gap: … }`**：间距是内联样式，类选择器的
优先级赢不过它，只有变量能改到里面。

#### 配方 1：表单列间隙（纵向字段组）

```css
:root { --a2ui-column-gap: 1.25rem; }   /* 默认 12px，字段组之间留 20px */
```

#### 配方 2：表单行间隙（一横排并排几个字段）

```css
:root { --a2ui-row-gap: 0.75rem; }      /* 并排字段之间 12px */
```

并排字段想要等宽，让 agent 在每个字段上写 `weight`（→ `flex-grow`）：这是协议里唯一能表达
比例的东西，渲染器不会替它猜。

#### 配方 3：操作按钮行

```css
/* 纯按钮行只想小间距；`:has()` 把它和并排字段行分开调 */
[data-a2ui-component="Row"]:has(> [data-a2ui-component="Button"]) {
  --a2ui-row-gap: 0.5rem;
}
```

#### 配方 4：列表项

```css
:root { --a2ui-list-gap: 0.25rem; }     /* 表格型列表贴紧一点 */
```

`List` 单独一档、不跟着 `--a2ui-row-gap` 走：列表方向由 `direction` 决定，与页面里那一横排
`Row` 不是一回事。

#### 配方 5：只改一块 surface

```css
[data-surface-id="checkout"] { --a2ui-column-gap: 1rem; }
```

#### 配方 6：只改卡片内部的纵向排布

```css
[data-a2ui-component="Card"] > [data-a2ui-component="Column"] { --a2ui-column-gap: 0.75rem; }
```

#### 配方 7：彻底关掉，改用相邻兄弟接管

```css
:root { --a2ui-gap: 0; }

[data-a2ui-component="Row"] > * + * { margin-left: 0.75rem; }
[data-a2ui-component="Column"] > * + * { margin-top: 1rem; }
```

只有 `--a2ui-gap` 能一次清掉三档；逐个把三档设成 0 效果一样。

#### 配方 8：全局换一套尺度

```css
:root { --ui-spacing: 0.3rem; }         /* 4px 栅格的基准，默认值就是 .25rem */
```

`--ui-spacing` 同时被 `@ui-sdk/core` 的部件内部使用，只想调 A2UI 的间距就别动它。

**没有 `data-a2ui-id`**：现在选不到"第几个 Column"。要给某一段构图单独定间距，要么整块按
`data-surface-id` 改，要么把这段构图做成语义组件。

### 语义组件：把固定构图收成一个组件

间距真正稳定下来的做法不是继续加 CSS 特例，而是把"图标 + 文字""按钮组""表单分组"这类
固定构图做成宿主自己的组件：内部结构由组件决定、间距写在组件里，`Row` / `Column` 的默认值
就退回"只保证不贴死"。`apps/a2ui-vue-demo/src/demo/biz/` 里的 `IconText` / `ButtonGroup` /
`FormSection` 就是三个最小例子（schema 与组件写在一起，走 `catalogFromRegistry` 进能力声明）。

## 硬约束

`src/**` 不得 `import "vue"`，也不得引用 `.vue`。core 里有一条源码扫描测试守着这条线：
协议实现只写一遍，适配器只写模板。

## 双向 RPC

出站消息统一归一化为 `A2uiOutboundMessage`（`action` / `callAgentFunction` /
`rendererFunctionResponse` / `error`），宿主用 `toWireMessage()` 转成 1.0 信封发出去。
反方向用 `process()`（后台执行）或 `processAsync()`（可 await、可传 `userActivated`）。
没有出站接收方时，远程调用立刻抛 `NO_OUTBOUND`，不会空等超时。

## 版本

`0.1.0-beta.2` 对应 A2UI **1.0**。0.9 / 0.9.1 未适配。

Apache-2.0。
