# 发布流程：`@ui-sdk-a2ui` 全家族（core + vue / react / svelte / solid / angular / web）

七个包**同号发布**（lockstep），顺序固定为 core → 各框架适配器（适配器之间顺序无关）。

> 只讲这个家族。`@ui-sdk-agent/driver` 是单包、独立版本号，流程见 [release-driver.md](./release-driver.md)。

- `develop`：开发分支，工程内依赖一律 `workspace:*`
- `main`：已发布状态，tag 打在这里
- 版本号只在**发布提交**里 bump；依赖写法任何分支都不改

> 新增适配器时只改本文件的包清单：`check:publish` / `check:consumer` 的 `packages` 数组、根 `package.json`
> 的 demo 入口，以及下面的命令列表。

---

## 0. 前提

| 事项 | 要求 |
| --- | --- |
| npm 凭据 | 用户级 `~/.npmrc` 的 `//registry.npmjs.org/:_authToken`，一个 granular token 覆盖 `@ui-sdk-agent` 与 `@ui-sdk-a2ui`，**必须勾 Bypass 2FA**（账号只有安全密钥，CLI 输不了 OTP） |
| 发布命令 | `pnpm publish`。`workspace:*` 只有 pnpm 会替换成真实版本，`npm publish` 会原样发出去 |
| 注册表 | 本机默认 registry 是 npmmirror，但两个包的 `publishConfig.registry` 指向 `https://registry.npmjs.org/`，发布自动走 npmjs |
| 分支 | 所有开发已在 `develop` 合并完毕，工作树干净 |

---

## 1. 预检（develop）

```powershell
git status --short                    # 必须为空
git rev-parse --abbrev-ref HEAD       # develop
pnpm install --frozen-lockfile
npm whoami --registry https://registry.npmjs.org/    # 期望 zhouwf
foreach ($n in @("core","vue","react","svelte","solid","angular","web")) {
  npm view "@ui-sdk-a2ui/$n" versions --json
}
```

最后三条用来确认目标版本号没被占用。版本一旦发布就不可覆盖，被占用只能 bump 到下一个号。

## 2. 版本一致 + 门禁

先确认七个包的 `CHANGELOG.md` 都补了本轮版本的小节（`## 0.1.0-beta.x`），且内容与提交对得上。
`CHANGELOG.md` 在 `files` 里，会随 tarball 一起发出去，不是仓库内文档。

```powershell
node -e "const names=['core','vue','react','svelte','solid','angular','web'].map(n=>['@ui-sdk-a2ui/'+n,require('./packages/a2ui-'+n+'/package.json').version]); const bad=names.filter(([,v])=>v!==names[0][1]); if(bad.length) throw new Error('版本不一致: '+JSON.stringify(names)); console.log('version:', names[0][1])"

pnpm typecheck
pnpm -r --filter "./packages/a2ui-*" test
# demo 测试逐个跑（并行时各自会触发包构建，容易撞车）
foreach ($d in @("a2ui-vue-demo","a2ui-react-demo","a2ui-svelte-demo","a2ui-solid-demo","a2ui-angular-demo","a2ui-web-demo")) {
  pnpm --filter "@ui-sdk-example/$d" test
}
# demo 生产构建：模板 / 装饰器 / 插件链路的问题只有这一步才会暴露
foreach ($d in @("a2ui-vue-demo","a2ui-react-demo","a2ui-svelte-demo","a2ui-solid-demo","a2ui-angular-demo","a2ui-web-demo")) {
  pnpm --filter "@ui-sdk-example/$d" build
}
pnpm check
```

`pnpm check` 依次跑：

| 命令 | 检查内容 |
| --- | --- |
| `check:deps` | 工程内依赖必须全是 `workspace:`；`overrides` 不允许 `link:` 自家包；所有适配器与 demo 引用的上游 `@ui-sdk/*` 必须是同一个版本（否则页面里会装进两份 primitives 和两份 CSS） |
| `check:publish` | 真实打包后的清单：`main`/`types`/`exports` 指向 `dist`、依赖里没有 `workspace:`、每个适配器对 core 的依赖 == core 实际版本、有 `dist` 无 `src/`、`dist` 里没有入口到不了的产物（含 `.svelte` 引用边） |
| `check:consumer` | 仓库外干净项目装七个 tarball：Vue / React SSR 渲染同一条 surface；Vue / React / Solid / Angular / Web Components 的 `.d.ts` 过类型检查。Svelte / Solid / Angular / Web 的 dist 是客户端产物（Svelte 转发 `.svelte`、Solid 走 `@solidjs/web` 的 client 条件、Angular 上游是 partial 声明需要 Linker、Web 入口注册自定义元素并触碰 DOM），运行时验证放在各自 demo 的消费者测试里 |

任一失败就停，不要带着红灯发版。

## 3. 合 main 并打 tag

先确认 main 是 develop 的祖先（能快进）：

```powershell
git merge-base --is-ancestor main develop; "exit=$LASTEXITCODE"   # 0 才能 --ff-only
git rev-list --count develop..main                                # 0 表示 main 没有独有提交
```

```powershell
git switch main
git merge --ff-only develop
# 只给这一轮真正要发的包打 tag：已发布过的包 tag 已存在，不要重复打、也不要移动
# 例：本轮新增 svelte / solid / angular / web
foreach ($n in @("svelte","solid","angular","web")) {
  git tag -a "@ui-sdk-a2ui/$n@0.1.0-beta.1" -m "@ui-sdk-a2ui/$n 0.1.0-beta.1"
}
git push origin main --tags
```

补发单个适配器时（例如 core / vue 已经是 beta.1、只新增 react），只给 react 打 tag 并发布，
core / vue 保持不动 —— 它们的 tag 指向的是 registry 上那批产物对应的提交。硬要给三个包都打 tag
会直接报 `already exists`；移动已推送的 tag 更糟，会让 tag 和 registry 上的代码对不上。
tag 一律用 annotated（`-a -m "<包名> <版本>"`），与已有 tag 保持一致。

tag 命名沿用仓库约定 `<包名>@<版本>`（与 `@ui-sdk-agent/driver@0.1.0-beta.1` 一致）。
先 tag 再发布：发布失败时 tag 仍指向"本来要发的那个提交"。

## 4. 发布（core → 各适配器）

```powershell
Push-Location packages/a2ui-core
pnpm publish --tag latest
Pop-Location
npm view @ui-sdk-a2ui/core@0.1.0-beta.1 version
```

core 的 `latest` 可见之后再发适配器（它们的依赖要求 core 已可解析）：

```powershell
foreach ($n in @("vue","react","svelte","solid","angular","web")) {
  Push-Location "packages/a2ui-$n"
  pnpm publish --tag latest
  Pop-Location
  npm view "@ui-sdk-a2ui/$n@0.1.0-beta.1" dependencies
}
```

逐个发也可以，失败时只重发失败的那个（见「失败处理」）。

上面这个循环是**全量发布**的做法。只补发部分包时（例如本轮只新增 svelte / solid / angular / web），
已经在 registry 上存在同版本号的包（core / vue / react 的 `0.1.0-beta.1`）**要跳过** ——
`pnpm publish` 对已存在的版本号会被 registry 拒绝，第 1 步的 `npm view <包> versions` 就是用来判断该发哪几个。

必须在**包目录里**执行。`pnpm -C packages/a2ui-core publish` 在 pnpm 10.28.2 上会失败，npm 报 `EUSAGE`。
实测 pnpm 拼给 npm 的 argv 是：

```
npm publish --ignore-scripts <tarball>.tgz packages/a2ui-core publish --tag latest
```

目录路径和多出来的一遍 `publish` 都成了多余的位置参数，npm 把它们当用法错误直接退出（tarball 已经打好了，
但一条都没发出去）。`Push-Location` 进去执行就没有这个问题。

每个适配器都要看到同一条依赖声明（`npm view ... dependencies` 的输出里 core 等于本轮版本）：

```json
{ "@ui-sdk-a2ui/core": "0.1.0-beta.1" }
```

### 为什么用 `latest`

这个项目首发就是预发布号，希望 `npm i @ui-sdk-a2ui/vue` 直接装到，不需要用户知道 `@beta`。
后续发 `0.1.0` 稳定版时会覆盖 `latest`，属于正常的 semver 升级（`0.1.0` > `0.1.0-beta.1`），
不会出现"降级"。代价是 `latest` 在首发阶段指向预发布版本，对外说明里要写清楚状态。

注意：返回 `PUT 202` + "being processed" 是正常的异步校验，packument 要 **2–3 分钟**才出现，
这段时间 `npm view` 查不到该版本，不要重复发布。

首次发布一个新包时，registry 会先出现一个 `0.0.0-stage` 占位版本（描述是 "Temporary package placeholder
for staged publishing"），真实版本校验通过后 `latest` 才指过去。这是发布管线的正常过程，**不是**
`npm stage publish` 的残留，不要尝试清理。

注意这个占位版本**会一直留在 `versions` 列表里**（`npm view <包> versions` 会同时列出 `0.0.0-stage`
和真实版本），它不会因为真实版本发布而消失 —— 判断发版有没有成功看的是 `dist-tags.latest` 和具体版本号，
不是 `versions` 里有没有这个条目。

## 5. registry 侧验收

不要只信 `npm view`，在仓库外实际装一次：

```powershell
$dir = Join-Path $env:TEMP "a2ui-registry-check"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Push-Location $dir
npm init -y | Out-Null
npm i @ui-sdk-a2ui/vue@0.1.0-beta.1 vue --no-audit --no-fund
npm i @ui-sdk-a2ui/react@0.1.0-beta.1 react react-dom --no-audit --no-fund
npm i @ui-sdk-a2ui/svelte@0.1.0-beta.1 svelte --no-audit --no-fund
npm i @ui-sdk-a2ui/solid@0.1.0-beta.1 solid-js @solidjs/web --no-audit --no-fund
npm i @ui-sdk-a2ui/angular@0.1.0-beta.1 @angular/core @angular/common --no-audit --no-fund
npm i @ui-sdk-a2ui/web@0.1.0-beta.1 --no-audit --no-fund
foreach ($n in @("vue","react","svelte","solid","angular","web")) {
  Get-Content "node_modules\@ui-sdk-a2ui\$n\package.json" | Select-String "@ui-sdk-a2ui/core"
}
Pop-Location
```

期望：六个适配器的 `"@ui-sdk-a2ui/core"` 都是 `0.1.0-beta.1`，并且 `node_modules\@ui-sdk-a2ui\core`
只装了一份（说明传递依赖在 registry 上可解析、没有重复实例）。

运行时再验一次：Vue / React 跑一段 SSR 渲染（`renderToString` 出 `data-a2ui-surface` 与 Text 内容）；
Svelte / Solid / Angular 不必在 Node 里渲染 —— 它们分别依赖 vite 插件编译 `.svelte`、
`@solidjs/web` 的 client 条件、Angular Linker，`pnpm check:consumer` 与各自 demo 的消费者测试已经覆盖。
只要上面五条依赖声明正确、`node_modules\@ui-sdk-a2ui\<包>\dist\index.js` 存在，就说明 tarball 可用。

```powershell
Remove-Item -LiteralPath $dir -Recurse -Force
```

## 6. 合回 develop

```powershell
git switch develop
git merge --ff-only main      # 已在同一提交时会提示 Already up to date
git status --short            # 仍为空
```

因为发布提交就是 develop 的 HEAD，这一步不产生新提交。仓库里的依赖继续保持 `workspace:*`，
开发环境不变；demo 也不需要改，它走 workspace 链接。

---

## 本轮：`0.1.0-beta.3` 与 `beta.2` 的差异

- **七个包全部 bump**：core 新增校验展示与一整组几何 helper，六个适配器的字段组件都改了校验展示、
  部分组件补了内联几何，所以这一轮没有"跳过已发布包"的情况，七个 tag 都是新的。
- **上游 `@ui-sdk/*` 不动**：仍是 `beta.25`。唯一升级的是 `@a2ui/web_core` 0.17 → 0.18（只在 core 声明）：
  它的 `ExpressionParser` 要求 UAX #31 标识符、`ChoicePicker` 不再 `width:100%`（只作用于官方自定义
  元素），两条判定与验收写在 `docs/a2ui-beta3-plan.md` 的 B1。
- **新增公开 API**：core 的 `defineCatalog` / `catalogFromRegistry` / `assertCatalogMatchesRegistry`、
  `componentContract` / `assertComponentContract`、`revealOf` / `hasFieldContent`，以及
  `invalidFieldStyle` / `stackGap` / `buttonStyle` / `captionStyle` / `imageVariantStyle` /
  `videoStyle` / `chipsGroupStyle` / `chipStyle`；六个适配器多导出 `ComponentNode` 与三个 catalog
  入口，节点视图多 `touched` / `invalid` / `message`。
- **默认几何与校验时机变了**：`Row` / `Column` / `List` 默认 12px 间距、`Card` 默认内边距与 1px 描边、
  字段下方预留一行错误槽、空字段开局不再显示红边（用户写过才提示）。全部挂在 `--a2ui-*` 变量后面，
  宿主一行 CSS 即可接管或关掉；发布前用六个 demo 目测一遍表单密度、聚焦描边与校验提示。
- **发布前多一步**：demo 除了 `test` 还要逐个 `build`，模板与插件链路的错误只在这一步暴露。

---

## 不要做

| 禁止 | 原因 |
| --- | --- |
| `npm publish` | 不替换 `workspace:*`，装的时候直接解析失败 |
| 重发同一个版本号 | npm 不允许覆盖，只能 deprecate 后 bump |
| `npm unpublish` | 72 小时窗口限制，已下载的消费者也收不回来 |
| 在 main 上改依赖版本 | 两分支永久分叉，之后每次合并都在 `package.json` 上冲突 |
| `npm stage publish` | 直接把 tarball 交给 registry，**不经过 pnpm**，`workspace:*` 不会被替换；且暂存条目只能交互式 2FA 批准，本机（只有安全密钥）走不通 |

## 失败处理

- 单个包失败（例如 core 已成功、vue 失败）：**不要重发 core**，修好失败的包后用同一个版本号重发它。
  适配器之间互不依赖，一个失败不影响另一个已经发出去的。
- 版本已经不可用：`npm deprecate @ui-sdk-a2ui/vue@0.1.0-beta.1 "原因"`，然后 bump 到 `0.1.0-beta.2`
  从第 2 步重走。
- 只删 tag 不删包：`git tag -d <tag>` + `git push origin :refs/tags/<tag>`。包已发布时删 tag 没有意义，
  以 registry 为准。
