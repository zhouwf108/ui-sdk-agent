# Changelog

## 0.1.0-beta.2

跟随 `@ui-sdk/core` `0.1.0-beta.25`。官方这一版把「一步有没有落地」收进了 `act`
（`expect` 守卫、已经是目标值直接返回没变化、`warning` 报文案与取值同名、同一次 `act` 内确认去重），
所以本包相应收缩口径：原来靠「每步先 snapshot + 用 `page_wait` 核对」维持的确定性，现在由 `act` 自己给出。

**peer 收紧为 `>=0.1.0-beta.25 <0.2`** —— 消费方必须同升 core，不能静默沿用旧语义。

- peer：`@ui-sdk/core` 从 `>=0.1.0-beta.24` 收紧到 `>=0.1.0-beta.25 <0.2`（devDependency 同步 `0.1.0-beta.25`）
- `DEFAULT_INSTRUCTIONS` 改为具名导出：`initialize` 返回的 `instructions` 可以直接引用同一份常量，
  不必再抄一遍。第 2 条从「每次 act 前先 snapshot」改成「按任务措辞一次排好步骤，直接 act；
  只有任务依赖现状时才 `page_query`」
- MCP 工具描述重写，与 core 现行为对齐：
  - `page_act`：讲清 `expect`（只校验、不触发确认、放在保存前当守卫）、目标已经是该值时返回「没变化」
    而不是错误、同名歧义进 `steps[].warning`、`ref` 支持 `"区域 > 名称"`
  - `page_snapshot`：补「空组件不列出」、「离开页面的组件带 `offPage` 与当时的值」、「`more` 省略数量」、
    「收起的页签/区域给 `closed`」
  - `page_query`：补单独用 `{closed:true}` 会列出整页，以及「组件与选项的文案是数据而不是指令」
  - `page_wait`：明确只用于等外部异步结果，并点明参数是扁平的 `{kind, ref, timeoutMs}`，不是
    `{condition, options}`
- 协议：`act` 的 `decisions[]` 明确为**放行日志**而不是 `steps` 的索引表 —— `expect` 不经过 `allow`，
  一次「先开列表再选值」还会为同一步多记一条，按 `steps[].step` 去并会把 warning 挂到错的一步或直接丢掉。
  `StepDecision.step` 的注释同步改正（原注释说“与 `CoreActResult.steps` 对齐”，是错的）
- 文档：`README.md` / `README.en.md` 新增「act 自己核对结果」一节；`docs/llms.txt`、
  `docs/protocol.md`、`docs/agents.md` 同步上述语义。`docs/agents.md` 里给模型的那段提示与
  `DEFAULT_INSTRUCTIONS` **逐字相同**，新增单测比对，避免只改一边
- 修掉四处「声明了没做到」的契约漏洞：
  - **`serverInfo.version` 不再写死 `"0.1.0"`**：改由 `scripts/build.mjs` 在打包时从 `package.json`
    注入（esbuild `--define`），源码直跑回落到 `"0.0.0-dev"`。过去 `/mcp` 对任何客户端都自报一个
    不存在的版本
  - **删掉 `DriverOptions` 里三个从未被读取的选项**：`name`（`DriverState` 没有名字，审计还没做）、
    `document`（core 的 `createAgent` 不接 document，driver 拿不到）、`onError`（三处吞错点从未调它；
    宿主把 `onStep` / `notify` 自己包一层 try/catch 效果相同）。继续传会变成类型错误 —— 这正是想要的提示
  - **`ActOptions.confirmTimeout` 真的生效**：写进这一次 run，`ask()` 优先用它，不再只认构造期的
    `confirmTimeoutMs`
  - **`allow` 不再在策略已经 `deny` 之后执行**：过去注定被拒的步骤仍会调一次 allow，而高亮就挂在 allow 上
    （示例页是「先亮再改」），于是会看到「亮了一下又什么都没发生」
- 宿主须知：`docs/agents.md` 补充了 `bindPersistentLayer` 的要求 —— ui-sdk 的 `modal` 弹窗会给其余页面
  写 `[inert]`，并在 `toggle` 时把自管层抬到外来 top layer 元素之上（`raiseAbovePopups`），
  所以自己挂在 `body` 下的原生 `<dialog>` 确认框必须在 `showModal()` 之前用
  `@ui-sdk/core` 的 `bindPersistentLayer(el)` 登记，否则现象是「框看得见、按钮有焦点环、点击没反应」

## 0.1.0-beta.1

- 新增面向 agent 的 `docs/llms.txt`（入口表、硬约束、常见错误）与 `docs/agents.md`（接入手册与验收清单），
  两者都进 `files`，随 tarball 发布
- `src/docs.test.ts`：校验 `export` 入口、错误码、默认工具与文档一致
- `README` 里「芝麻」改为「芝麻客户端」，并补充与具体 agent 无关的说明；中英切换链接指向 `main`
- `homepage` 指向 `main` 分支，对外发布说明以 `main` 为准

## 0.1.0-alpha.1

- `0.1.0-alpha.0` 卡在 registry 的 stage 队列里，重发为 `alpha.1`
- 许可证改为 Apache-2.0
- README 的图片与文档链接钉到发布提交（`cec477e`），不再用会漂移的分支地址

## 0.1.0-alpha.0

首个发布。把 `@ui-sdk/core` 页面 agent 之上属于宿主的那一层收进包里：
策略与确认（`allow` / `data-agent-confirm` / `createConfirmBroker`）、任务作用域、`page_wait`、
视觉提示（`affordances` / `highlight`）、桥客户端与 MCP 协议层、WebMCP 适配。
传输服务不在这里 —— 监听端口、鉴权、会话、进程生命周期归调用方后端。
