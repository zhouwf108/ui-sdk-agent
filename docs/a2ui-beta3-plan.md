# A2UI `0.1.0-beta.3` 计划

> 立项日期：2026-12-16　｜　分支：`develop`　｜　上一版：`0.1.0-beta.2`（已发布，七包 + driver 各打 tag）

## 0. 起点事实

| 项 | 状态 |
| --- | --- |
| 本仓库七包 | `@ui-sdk-a2ui/{core,vue,react,svelte,solid,angular,web}@0.1.0-beta.2` 已发布 |
| 上游 `@ui-sdk/*` | `0.1.0-beta.25`（registry 上仍是最新，无 beta.26，本版**不跟上游**） |
| `@a2ui/web_core` | 我们钉 `^0.17.0`；官方已发 **0.18.0**（2026-12-12） |
| `@a2ui/agent` | 0.4.0（agent 侧，非本仓库依赖，只做兼容性说明） |
| A2UI 协议 | `v1.0` 为 `current`，`versions.json` 无 v1.1 |

## 1. 主题

beta.2 是「能力协商 + 宿主钩子」的一版，把协议里的欠账补齐了。beta.3 只做两件事：

1. **跟上游**：把唯一的硬依赖 `@a2ui/web_core` 从 0.17 升到 0.18，吃掉它对数字字符串格式化函数的真实修复。
2. **打通自定义 catalog**：让「18 个 basic 之外，业务自己扩展的组件」真的能走完 `组件定义 → catalog JSON → 能力声明 → agent 认识` 这条链。这是 a2ui 在业务系统里（请假单、订单这类动态表单）唯一还没闭环的地方。

其余一律不做，理由见 §3。

此后又追加了两批，都是真实对话里暴露出来的、不修就没法用的问题：**B5 流式投递的拓扑校验**（逐帧变长的 `updateComponents` 被整帧丢弃、同一条错误报两遍）与 **B6 最小几何默认值**（协议没有 `gap` / `padding`，生成出来的表单行行紧贴、校验提示一出现就跳）。

## 2. 范围

### B1 上游 `@a2ui/web_core` 0.18.0 升级

| 编号 | 任务 | 验收 |
| --- | --- | --- |
| B1.1 | `a2ui-core` 依赖 `^0.17.0` → `^0.18.0`，跑通 typecheck + 全部包测试 | 七包 + 六 demo 全绿，无 `any` 逃逸 |
| B1.2 | BREAKING·`ExpressionParser` 要求 UAX #31 标识符：确认 catalog 里 14 个函数名与参数名合法（`formatCurrency` / `formatDate` 这类 camelCase 属合法标识符），并在 README/llms.txt 写一句「自定义函数名不能用 `my-fn`、`a.b`」 | 有一条断言 catalog 内全部函数名/参数名通过 UAX #31 的测试 |
| B1.3 | BREAKING·`GenericBinder` 要求 `valid === true` 严格布尔：我们 catalog **只声明 schema、implementations 全来自 web_core basic catalog**，不自带 validator，因此判定为无影响——但要把这个判定写成测试，而不是结论 | 测试断言 `required` / `regex` 的返回值 `{ valid }` 是严格布尔 |
| B1.4 | BREAKING·`ChoicePicker` 不再 `width:100%`：只作用于官方自带自定义元素，六端用 `@ui-sdk/*` 部件 → 无影响；用六端 demo 视觉回归确认 | 六端 demo 的 ChoicePicker 在多选/单选下宽度不变 |
| B1.5 | 新增的 `@a2ui/web_core/universal/host`：**评估后不采用** `bindHostAccessibility`。理由：它的契约绑定官方元素类型，我们的无障碍从 `@ui-sdk` 部件属性出发（`ariaAttributesOf`），换过去等于引入一层官方元素模型 | 在 `a2ui-web` 的 README 写清「为什么不用官方 host 契约」 |
| B1.6 | 收益用例：`TextField(variant:"number")` 写进 dataModel 的是字符串，0.18 修好了 `numeric` / `formatNumber` / `formatCurrency` 对数字字符串的处理 | 新增一条端到端测试：number 输入 → `formatCurrency(@amount)` 不再抛错 |
| B1.7 | 升级后 `Catalog.fromJson()` 接受 `@catalogId` / `@metadata` / `@accessibility` / `@checks` mixin 键 | 测试用 0.18 加载 `a2ui-core/src/catalog/ui-sdk.v1.json`，18 组件、`toJson()` 可回环 |

风险点只有一个：升级可能连带暴露 web_core 内部行为差异，所以 **B1 要单独一次提交，并且六端全量复验（测试 + demo build）通过后再进 B2**。

### B2 自定义 catalog 闭环

现状：`defineA2uiComponent()` 只登记「组件名 → 框架实现」，`Catalog.derive()` 只能改 id，`addCatalog()` 只接受已经构造好的 `Catalog`。于是业务方要扩展组件时，得**手写一份 v1.0 catalog JSON**，且要自己保证它和注册表里的组件名一致——没有任何工具帮忙，也没有任何用例证明这份 catalog 能被 agent 侧认识。

| 编号 | 任务 | 验收 |
| --- | --- | --- |
| B2.1 | 新增 `packages/a2ui-core/src/catalog-build.ts`：`defineCatalog({ id, components, functions })` → 产出与 `ui-sdk.v1.json` 同构的 v1.0 catalog，带 `toJson()` / `toCatalog()` | 单元测试：定义 2 个组件 + 1 个函数，`toJson()` 结构与内置 catalog 同构，`toCatalog()` 可 `Catalog.fromJson()` 往返 |
| B2.2 | `definition.schema`：`defineA2uiComponent` 增加可选的组件 `schema`（JSON Schema 片段），`catalogFromRegistry(registry)` 把它收集成 catalog；**缺 schema 的组件直接报错**（静默跳过会让 agent 收到一个不完整的 catalog） | 缺 schema 抛 `TypeError`，带 schema 时正确产出 |
| B2.3 | 一致性校验 `assertCatalogMatchesRegistry({ catalog, registry })`：双向比对组件名集合，供宿主在启动时自检 | 多一个/少一个都给出可读报错的测试 |
| B2.4 | 能力声明闭环：`getRendererCapabilities({ includeInlineCatalogs: true })` 的输出里带上自定义 catalog，并用 `@a2ui/agent@0.4.0` 在测试里真的消费一次 | 测试把能力声明喂给 agent 的 catalog 解析，自定义组件名可见 |
| B2.5 | 六端接线：`defineA2uiComponent` 的 `schema` 字段六端签名一致（core 定义，六端只填 `component`）；vue demo 加一个「自定义 catalog + 自定义业务组件」的可运行场景 | vue demo 能渲染出自定义组件，且 `addCatalog` 后能力声明包含它 |
| B2.6 | 其余五端只加注册测试，不做 demo 场景（避免六份业务示例各自漂移） | 每端一条「注册自定义组件后能渲染」的测试 |

**范围红线**：`defineCatalog` 只接受调用方显式写出的 JSON Schema 片段，**不做 TS 类型 → JSON Schema 推导**。一旦开始推导，就是在自制 DSL，报错栈和 schema 兼容性都会失控，和当初拒绝「组件模板 DSL」是同一个理由。

### B3 七端一致性（需你拍板，可切到 beta.4）

**问题**：七端各自的 `render.test.ts` 是同一份 payload 逐端手抄的，期望值也是「照着这一端当时的行为」写的。所以某一端把 `weight` 映射错、漏实现一个 prop，这一端的测试照样过，其它六端根本没跑到那段代码。**没有任何断言在说「七端对同一份 payload 应该给出同一个结果」**。

名字层面已经有守（每端 `index.test.ts` 断言注册表 18 个组件名 === catalog 组件名），缺的是**属性与状态**层面。

分两档，成本差一个数量级：

| 档位 | 做法 | 能抓 | 成本 |
| --- | --- | --- | --- |
| **B3-lite** | 共享契约表（每组件支持哪些 prop、枚举取值），七端从注册表/实现读出来跟表比对 | 某端少实现一个 prop、枚举取值不一致 | S |
| **B3-full** | `a2ui-core` 放 golden（payload + 归一化输出：`{component, variant, weight, text, aria-label, invalid}` 树），七端各写一个 normalize runner 比对 | 上面全部 + 状态/校验/a11y 传递不一致 | L（六端 mount 方式差异各要一份适配） |

两档都**抓不到**纯视觉差异（颜色、聚焦描边——那是 `@ui-sdk/*` 部件各自的 CSS），那类靠六端 demo 目测，不替代人工过目。

**建议**：beta.3 只做 **B3-lite**，B3-full 留到接口冻结、有真实用户时再做。

**已定（2026-12-16）**：只做 B3-lite，落地如下。

- `packages/a2ui-core/src/contract.ts` 提供 `componentContract`（组件名 → `props` / `enums` / `required`）与
  `assertComponentContract()`。表**不手抄**：从 `uiSdkCatalog.toJson()` 推导，展开 `allOf` / `oneOf` 与
  `common_types.json#/$defs/...`。上游 basic catalog 一变，表跟着变。
- `CONTRACT_COMMON_PROPS` 圈出由 core helper 处理的属性（`weight` / `child` / `children` /
  `align` / `justify` / `direction` / `@checks`），适配器只声明自己真正读的那一层。
- 六个适配器各有一条 `contract.test.ts`：声明表与 `componentContract` 双向比对，
  漏声明、多声明、把通用属性也写进来、组件集合对不上，四种都会点名并抛错。
- 明确抓不到的东西（写在测试文件头里，避免后来者误判覆盖面）：
  「属性接上了但映射错」需要 B3-full 的 golden 比对；颜色/聚焦描边属于 `@ui-sdk/*` 的 CSS，只能人工过目。

### B5 流式投递（追加，2026-12-16）

现象：接真模型后，界面块要等整块结束才出现；界面上刷几十条重复红字。

| 编号 | 任务 | 验收 |
| --- | --- | --- |
| B5.1 | `store.deferTopology()` + `store.checkTopology(surfaceIds?)`：投递阶段按官方 `@a2ui/agent` 的 `IN_PROGRESS_VALIDATION` 应用（未知组件仍拒绝），块闭合后按整树严格复检；孤儿只查「自上次检查以来新增或替换」的组件 | 逐帧投递一张会不断变长的表单，中间帧不再整帧丢弃；块结束后仍有悬空引用则报错 |
| B5.2 | 错误去重：组级 `onError` 已经转发每个 surface 的 `onError`，surface 那条重复订阅删掉 | 一条错误只回调一次 |
| B5.3 | 丢掉缺 `value` 的 `updateDataModel` 半成品帧：解析器在值没写完时会先发一帧只有 `surfaceId` 的消息，照「无 `path` = 整份数据模型」处理会把根设成 `undefined`，表单被清空 | 中间帧不改变数据模型，`@checks` 不再连锁报 `EXPRESSION_ERROR` |
| B5.4 | 宿主侧缓冲：`agent-playground` 的 `server/turn.mjs` 用一个块内的 `pendingData` / `flushData`，把同一块的连续数据帧合并后再发 | 界面上是逐块长出来，不是整块闪现 |

### B6 最小几何默认值（追加，2026-12-17）

用户反馈「生成出来的表单排版不好看：行与行之间没有间隙，校验提示文本出现时高度抖动」。核对 A2UI 1.0 basic catalog：`Row` / `Column` / `List` 只有 `children` / `justify` / `align` / `direction` / `weight`，`Card` 只有 `child` / `weight` —— **没有 `gap`、`padding`**。也就是说模型无论怎么写都表达不出来，只能由渲染层兜底；只改一端会重现「各框架 demo 样式不一致」。

| 编号 | 任务 | 验收 |
| --- | --- | --- |
| B6.1 | `packages/a2ui-core/src/defaults.ts`：`STACK_GAP`（`--a2ui-gap`，默认 12px）、`cardStyle()`（`--a2ui-card-*`，内边距 / 描边 / 圆角）、`errorSlotStyle()`（一行正文高）；`stackStyle` 带上 `gap` | core 三条单元测试 |
| B6.2 | 六个适配器的 `Card` 接 `cardStyle()`，五个字段组件的错误提示改成常驻占位槽 | 七端各一条渲染测试：`gap` 含 `--a2ui-gap`、`Card` 样式含 `--a2ui-card-padding`、错误槽有 `min-height` 且无错时保留空行 |
| B6.3 | `web` 端错误槽用 `visibility` 切换（上游 `hidden` 走 `display: none !important`，会把高度折叠） | 同上 |
| B6.4 | 文档：七份 README 的「样式」章节列出默认值与变量、七份 CHANGELOG、core `docs/llms.txt`；`agent-playground` 的 system prompt 明确「协议没有 gap / padding，不要发明」 | 评审可读 |

范围红线：只给「不给就不可用」的几何，**不含设计 token**。底色、字体、颜色、聚焦描边仍归宿主 CSS；每条都留 `--a2ui-*` 变量，宿主一行即可接管或关掉（`--a2ui-gap: 0`）。B3-full 那种「纯视觉一致性」依旧不在这里解决。

### B7 样式对齐：补「协议写了、部件没有」的那几档（追加，2026-12-17）

拿官方 Lit 参考实现逐项比对后的结论：真正缺的不是审美，而是**协议字段写了、ui-sdk 部件却没有对应能力**的地方 —— 这些不给就白写。判据固定为「部件有没有」，有的一律交给部件，渲染器只补缺的一次、六端共用。

| 编号 | 任务 | 验收 |
| --- | --- | --- |
| B7.1 | `buttonStyle(variant)`：`@ui-sdk/core` 的 `web.css` 只有 `data-variant="solid"` / `"destructive"`，没有 `ghost`，`borderless` 映射到 `ghost` 是空操作 → 渲染器补无底无框 + `--ui-primary` 文字色；`default` / `primary` 仍交给部件 | core 一条：`borderless` 含 `--a2ui-button-borderless-*`，`primary` 返回 `undefined` |
| B7.2 | `captionStyle()` / `imageVariantStyle(variant)` / `videoStyle()`：`Text` 的 `caption` 没有字号档；`Image` 六个形态不给尺寸就是一整张满宽图；`<video>` 是 inline 元素、按内在尺寸渲染 | 六端各一条：caption 字号、avatar 圆形 40、Video 满宽 |
| B7.3 | `ChoicePicker` 的 `chips` 改用 ui-sdk 的 `ToggleGroup`（官方参考实现同样是 `role="group"` + `button[aria-pressed]`），只补换行与块间间距；颜色、按下态、键盘漫游归部件 | 六端各一条：`data-slot="toggle-group"`、`flex-wrap: wrap`、按下后写回 dataModel 数组 |
| B7.4 | `Column` 补 `width: 100%`，但**带 `weight` 时不给**：铺满会让每项 flex-basis 都是满宽、剩余空间为负，走按 basis 等比收缩，`Row` 里 2:1 的列会渲染成 1:1 | core 一条：`stackStyle({ weight: 2 }, "column").width` 为 `undefined` |
| B7.5 | 描边一律写 `border-width` 长写。实测（Svelte 端）：`border` 简写里带 `var()` 时 Chromium 的 CSSOM 会把**整条内联样式属性**丢掉，`padding` / `background` 一起消失 | core 一条：`borderless` / `cardStyle()` 不含 `border` 键 |
| B7.6 | 文档：七份 README 补五行变量表，并写明 `Card` 的 `padding` 是内联样式（宿主类选择器不生效）、`borderless` 在 `web.css` 里改不动；六个 demo 的 `style.css` 改走变量 | 评审可读；demo 观感不变 |
| B7.7 | `invalidFieldStyle(invalid)`：底座的 invalid 分支只有一半 —— 裸 `input` / `textarea` 有 `[data-invalid]`（红边）并把全局 4px 环染成 20% 红；数字框 `[data-slot="number-input-control"]` **没有 invalid 分支**（必填只红提示文字），日期 / 时间 / 密码这类「盒子包零件」的控件有红边、但聚焦时固定画 `outline: 4px solid var(--ui-ring)` 实心灰环，把 1px 红边淹掉（看起来「一聚焦反而变黑」）。后两类由渲染器补一次：红边 + 淡红环，颜色留 `--a2ui-invalid-border` | core 一条 + 六端各一条：invalid 时数字框 `border-color` 含 `--a2ui-invalid-border`、日期框 `outline-color` 含 `color-mix`；校验通过后内联值撤掉 |
| B7.8 | 宿主 token：`agent-playground` 的 `:root` 补 `--ui-radius: 0.6rem`，与六个 demo 一致（`web.css` 出厂是 0，直角会和卡片、气泡的圆角打架） | 产物里 `--ui-radius:.6rem` 落在未分层 `:root` |
| B7.9 | 校验提示时机：`@checks` 的求值结果不等于「该不该显示」。协议里没有 touched / dirty，`web_core` 的 binder 对空串实时求值即失败，渲染器原样透传 → agent 刚生成、用户还没碰过的空表单开局全红。新增 core `revealOf(validation, touched, value)`：`valid` 隐藏；`!touched` 且 `hasFieldContent(value)` 为假时隐藏；否则 `{ invalid: true, message: errors[0] }`。`touched` 在用户真的往字段写值时置位，不是 blur；agent 预填了非空但不合法的值仍立刻提示。提交级校验不归渲染器，agent 拿完整 dataModel 自己判断 | core 两条：`revealOf` 四种情形、`hasFieldContent` 边界；六端各两条：空字段开局无红边 / 写过再清空后有提示 |

不做：`Icon` 固定 24px、`Button` 自带 margin、`Card` 的 box-shadow / 底色 —— 这些是宿主的设计决策，不是「协议字段落不了地」。

变量名一律取官方 Lit 参考实现（`basic_catalog/components/*.js`）里的名字：`--a2ui-card-padding` / `--a2ui-card-border-radius`、`--a2ui-text-caption-color`、`--a2ui-choicepicker-gap` / `--a2ui-choicepicker-chip-border-radius`、`--a2ui-image-*-size`、`--a2ui-{row,column,list}-gap`、`--a2ui-list-padding`、`--a2ui-column-width`。宿主照官方配方写也能生效。只有官方没有的才用我们自己的名字：`--a2ui-button-borderless-*`（官方那档是无变量的 class）、`--a2ui-video-width`、`--a2ui-text-caption-font-size`（官方的 chip/caption 字号直接吃 `--a2ui-font-size-xs`，我们锚在 `--ui-font-size` 上）。

两处故意与官方不同：`Card` 的描边拆成 `--a2ui-card-border-{width,style,color}`（官方是 `--a2ui-card-border` 简写，恰恰会踩 CSSOM 丢弃整条内联样式的坑）；chip 圆角默认取 `--ui-radius` 而不是官方的 999px 药丸（chip 在 ui-sdk 里就是 `Toggle`，圆角归底座）。

### B4 文档与发版

| 编号 | 任务 |
| --- | --- |
| B4.1 | 七份 `CHANGELOG.md` 写 `0.1.0-beta.3` 小节 |
| B4.2 | 七份 `docs/llms.txt` 补 `defineCatalog` / `catalogFromRegistry` / `assertCatalogMatchesRegistry` 与 0.18 的函数名约束 |
| B4.3 | `docs/a2ui-vue-plan.md` §2.2/§2.3 标注「v0.9.1 兼容：不做」（本次决定） |
| B4.4 | 七包 `0.1.0-beta.3` + 六 demo 同版本；开发分支依赖保持 `workspace:*`，只在发布提交里 bump 到真实版本号 |

## 3. 本版不做

| 项 | 理由 |
| --- | --- |
| **v0.9.1 兼容** | 2026-12-16 决定：没有真实对接方，双版本解析会污染所有解析路径。真需要时单独开分支版本 |
| 内置 Markdown | 官方 0.18 已把 Markdown 做成宿主级注册表（`setMarkdownRenderer`），说明「宿主提供」是官方口径；我们只写文档说明怎么接 |
| Nuxt 模块 | 体验类，等有 Nuxt 用户再说 |
| Devtools / 消息回放 | 属调试工具，不是库能力 |
| driver `policy` / `confirm` 集成 | `@ui-sdk-agent/driver` 是「agent 操作真实页面」的能力，a2ui 是「agent 描述页面」；两者串起来要先定官方 `user_initiated_functions` 提案的口径，不抢跑 |
| 跟上游 `@ui-sdk/*` | 无新版本，本版不动 |

## 4. 顺序与里程碑

1. **M1**：B1 全绿（`a2ui-core` 依赖升级 + B1.2~B1.7 测试 + 六端复验）→ 一次提交
2. **M2**：B2.1~B2.3（core API + 校验）→ 一次提交
3. **M3**：B2.4~B2.6（能力闭环 + 六端接线 + vue demo 场景）→ 按主题拆提交
4. **M4**：B3-lite（已完成，2026-12-16 拍板）
5. **M5**：B4 文档 + 版本 bump → 发布

每完成一个里程碑都要过 `pnpm -r --if-present typecheck` + 包测试 + 六端 demo build，不攒到最后一起来。

## 5. 规模估计

| 项 | 规模 | 说明 |
| --- | --- | --- |
| B1 | S~M | 依赖升级本身小，成本在六端复验与三条 breaking 的判定测试 |
| B2 | M~L | 新 API 不大，成本在「和内置 catalog 同构」的细节与六端接线 |
| B3 | S（lite）/ L（full） | lite 只比契约表；full 的成本全在六端 DOM 归一化 |
| B4 | S | 七份文档 + 版本 |

## 6. 风险

- **B2 滑向自制 DSL**：已用红线约束（只收显式 schema，不推导）。
- **0.18 带来行为差异**：B1 单独提交 + 六端全量复验，出问题可整块回退。
- **B3 拖期**：预设「可切 beta.4」的出口，不让一致性矩阵卡住发布。
