# 发布流程：`@ui-sdk-agent/driver`

单个包，不和 `@ui-sdk-a2ui` 家族同号，也不和它们一起发。a2ui 七个包的流程见 [release.md](./release.md)。

- `develop`：开发分支，工程内依赖一律 `workspace:*`
- `main`：已发布状态，tag 打在这里
- 版本号只在**发布提交**里 bump

---

## 0. 前提

| 事项 | 要求 |
| --- | --- |
| npm 凭据 | 用户级 `~/.npmrc` 的 `//registry.npmjs.org/:_authToken`。同一个 granular token 同时覆盖 `@ui-sdk-agent` 与 `@ui-sdk-a2ui`，**必须勾 Bypass 2FA**（账号只有安全密钥，CLI 输不了 OTP） |
| 发布命令 | `pnpm publish`，且必须在**包目录内**执行 |
| 注册表 | 本机默认 registry 是 npmmirror，但包的 `publishConfig.registry` 指向 `https://registry.npmjs.org/`，发布自动走 npmjs |
| 分支 | `develop` 上开发完毕，工作树干净 |

---

## 1. 预检（develop）

```powershell
git status --short                    # 必须为空
git rev-parse --abbrev-ref HEAD       # develop
pnpm install --frozen-lockfile
npm whoami --registry https://registry.npmjs.org/    # 期望 zhouwf
npm view @ui-sdk-agent/driver versions  --registry https://registry.npmjs.org/
npm view @ui-sdk-agent/driver dist-tags --registry https://registry.npmjs.org/
```

后两条确认目标版本号没被占用。版本一旦发布就不可覆盖，被占用只能 bump。
`versions` 里会一直留着首发时的 `0.0.0-stage` 占位版本，它不代表发布失败，判断看 `dist-tags.latest`
和具体版本号。

## 2. 门禁

先确认包内 `CHANGELOG.md` 补了本轮版本的小节（`## 0.1.0-beta.x`）。它在 `files` 里，会随 tarball
一起发出去，不是仓库内文档 —— 漏了就是发一个没有变更记录的版本。

```powershell
pnpm --filter @ui-sdk-agent/driver test
pnpm --filter @ui-sdk-agent/driver typecheck
pnpm --filter @ui-sdk-agent/driver build        # 重建 dist/node/mcp.mjs
pnpm --filter @ui-sdk-example/web test          # 真实消费者：41 条
pnpm --filter @ui-sdk-example/web typecheck
pnpm --filter @ui-sdk-example/web build
pnpm check:deps                                 # 工程内依赖必须全是 workspace:
```

`pnpm check` 的另外两条（`check:publish` / `check:consumer`）只管 `a2ui-*` 七个包，**不覆盖 driver**。
driver 的等价检查是下面这条 + 第 5 步的 registry 侧安装。

真实打包清单（会跑 `prepack` → `build`，`--dry-run` 不落盘）：

```powershell
Push-Location packages/agent-driver
npm pack --dry-run
Pop-Location
```

要看到 `CHANGELOG.md`、`README.md`、`README.en.md`、`docs/{protocol,llms,agents}`、`src/**`（不含
`*.test.ts`）、`dist/node/mcp.mjs`。数量以输出为准，不写死在文档里。

构建产物里的版本必须是 `package.json` 的那个（`scripts/build.mjs` 注入，漏了 `/mcp` 就会对客户端
自报 `0.0.0-dev`）：

```powershell
Select-String -Path packages\agent-driver\dist\node\mcp.mjs -Pattern 'var PKG_VERSION' |
  ForEach-Object { $_.Line.Trim() }
# 期望：var PKG_VERSION = true ? "<package.json 里的版本>" : "0.0.0-dev";
```

## 3. 合 main 并打 tag

```powershell
git merge-base --is-ancestor main develop; "exit=$LASTEXITCODE"   # 0 才能 --ff-only
git rev-list --count develop..main                                # 0 表示 main 没有独有提交

git switch main
git merge --ff-only develop
git tag -a "@ui-sdk-agent/driver@0.1.0-beta.2" -m "@ui-sdk-agent/driver 0.1.0-beta.2"
git push origin main --tags
```

tag 命名 `<包名>@<版本>`，annotated（`-a -m`）。**先 tag 再发布**：发布失败时 tag 仍指向本来要发的那个提交。
同一个版本号已经打过 tag 就不要移动它 —— tag 和 registry 上的产物必须对得上。

## 4. 发布

```powershell
Push-Location packages/agent-driver
pnpm publish --tag latest
Pop-Location
```

必须在包目录里执行。`pnpm -C packages/agent-driver publish` 在 pnpm 10.28.2 上会失败：它拼给 npm 的 argv
把目录路径和多一遍 `publish` 当成多余位置参数，npm 报 `EUSAGE`（tarball 已经打好，但一条都没发出去）。

- 用 `--tag latest`：首发就是预发布号，希望 `npm i @ui-sdk-agent/driver` 直接装到。将来发 `0.1.0`
  稳定版会覆盖 `latest`，属正常 semver 升级，不会降级。
- 返回 `PUT 202` + "being processed" 是正常异步校验，packument 要 **2–3 分钟**才出现。这段
  `npm view` 查不到该版本，不要重复发布。

## 5. registry 侧验收

```powershell
$dir = Join-Path $env:TEMP "driver-registry-check"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Push-Location $dir
npm init -y | Out-Null
npm i @ui-sdk-agent/driver@0.1.0-beta.2 @ui-sdk/core --no-audit --no-fund
npm ls @ui-sdk/core
Get-ChildItem node_modules\@ui-sdk-agent\driver            # 期望有 CHANGELOG.md / docs / dist
Pop-Location
```

- `npm ls @ui-sdk/core` 只能有一份，且满足声明的 peer 范围（当前 `>=0.1.0-beta.25 <0.2`）。
  peer 收紧过的版本要特别看这一条：老 core 装上去应当在 `npm i` 时就报冲突，而不是运行期才出怪事。
- `node_modules/@ui-sdk-agent/driver/dist/node/mcp.mjs` 存在，`src/` 里没有 `*.test.ts`。

## 6. 合回 develop

```powershell
git switch develop
git merge --ff-only main      # 同一提交时提示 Already up to date
```

发布提交就是 `develop` 的 HEAD，这一步不产生新提交；仓库里的依赖继续保持 `workspace:*`。

---

## 失败处理

| 现象 | 处理 |
| --- | --- |
| 版本号已被占用 | `npm deprecate @ui-sdk-agent/driver@<版本> "原因"`，bump 到下一个号，从第 2 步重走 |
| 发布报 `403` / `E404` 带 scope | token 没覆盖 `@ui-sdk-agent`，或不是 Bypass 2FA 的那种，换 `~/.npmrc` 里的 token |
| 发布报 `EPUBLISHCONFLICT` | `versions` 里已有同号，先确认是不是刚才那次 202 还在处理中 |
| `prepack` 失败 | 包目录里先单独跑 `pnpm build`；`dist` 缺失时 tarball 里 `./mcp` 入口会指向不存在的文件 |
| 想只删 tag | `git tag -d <tag>` + `git push origin :refs/tags/<tag>`；包已发布时删 tag 没有意义，以 registry 为准 |

## 不要做

| 禁止 | 原因 |
| --- | --- |
| `npm publish` | 不替换 `workspace:*`，装的时候直接解析失败 |
| 重发同一个版本号 | npm 不允许覆盖，只能 deprecate 后 bump |
| `npm unpublish` | 72 小时窗口限制，已下载的消费者也收不回来 |
| `npm stage publish` | 不经过 pnpm，`workspace:*` 不会被替换；且暂存条目只能交互式 2FA 批准，本机走不通 |
| 在 main 上改依赖版本 | 两分支永久分叉，之后每次合并都在 `package.json` 上冲突 |

## 版本语义上的约束

- **peer 范围跟着 `@ui-sdk/core` 走。** 上游改了 `act` / `query` / `snapshot` 的语义就要收紧 peer
  并推一个 driver 版本，不能让人沿用旧 core 静默撞上新假设。收紧写在 `CHANGELOG.md` 里，
  并且是「必须同升 core」，不是「建议」。
- **传输实现不在包里。** 监听端口、鉴权、会话、进程生命周期归调用方后端；包只给页面侧 SDK 与协议语义。
  所以发版不涉及任何服务端代码，`scripts/` 的改动不影响这个包的版本号。
