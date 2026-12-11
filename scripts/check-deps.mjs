/**
 * 依赖写法检查：工程内引用 workspace 包，一律用 `workspace:` 协议。
 *
 * 开发阶段的要求是「包之间的依赖只有一种写法」。一旦有人把 `workspace:*` 换成
 * 真实版本号，本地 `pnpm install` 就会去 registry 拉那个版本，改了 `packages/` 下的源码
 * 也不会生效 —— 现象是「代码改了页面没变」，最难查。
 *
 * 发版时不需要改回真实版本号：`pnpm pack` / `pnpm publish` 会把 `workspace:` 改写成
 * 真实版本，改写只发生在 tarball 内部的 package.json（见 scripts/check-publish.mjs）。
 *
 * 检查三件事：
 *   1. 依赖 workspace 包必须写 `workspace:`
 *   2. `workspace:` 必须指向真实存在的 workspace 包（抓拼写错误）
 *   3. 根 package.json 的 `pnpm.overrides` 不允许用 `link:` 指向 workspace 包
 *      —— 它会静默盖掉声明的版本，让「验证真实版本」变成验证本地源码
 *
 * 用法：pnpm check:deps
 */
import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const DEP_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]

/** 只支持 `dir/*` 与 `dir`，遇到别的写法直接报错，避免悄悄漏检成员。 */
function workspaceMembers() {
  const yaml = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8")
  const patterns = yaml
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*-\s*["']?([^"'#]+?)["']?\s*(?:#.*)?$/)?.[1])
    .filter(Boolean)

  const dirs = []
  for (const pattern of patterns) {
    if (pattern.startsWith("!")) continue
    if (!pattern.includes("*")) {
      dirs.push(pattern)
      continue
    }
    if (!pattern.endsWith("/*")) {
      throw new Error(`pnpm-workspace.yaml 里的 ${pattern} 不是本脚本支持的 dir/* 形式`)
    }
    const parent = pattern.slice(0, -2)
    for (const name of readdirSync(join(root, parent))) {
      if (name.startsWith(".")) continue
      const dir = join(parent, name)
      if (statSync(join(root, dir)).isDirectory()) dirs.push(dir)
    }
  }
  return dirs
}

function readManifest(relDir) {
  const file = join(root, relDir, "package.json")
  return { file, dir: relDir, manifest: JSON.parse(readFileSync(file, "utf8")) }
}

const members = workspaceMembers().map(readManifest)
const rootManifest = readManifest(".")

/** 包名 → 相对目录，用来判断某个依赖是不是「我们自己的包」。 */
const byName = new Map([rootManifest, ...members].map((entry) => [entry.manifest.name, entry.dir]))

const problems = []
const edges = []

for (const { dir, manifest } of [rootManifest, ...members]) {
  for (const field of DEP_FIELDS) {
    for (const [name, range] of Object.entries(manifest[field] ?? {})) {
      const target = byName.get(name)
      const value = String(range)
      if (target === undefined) {
        if (value.startsWith("workspace:")) {
          problems.push(`${dir}: ${field}.${name} 写了 ${value}，但工程里没有这个包`)
        }
        continue
      }
      const ok = value.startsWith("workspace:")
      edges.push({ from: manifest.name, field, to: name, range: value, status: ok ? "workspace" : "真实版本" })
      if (!ok) {
        problems.push(`${dir}: ${field}.${name} 是 ${value}，应写成 workspace:*（它指向 ${target}）`)
      }
    }
  }
}

for (const [name, range] of Object.entries(rootManifest.manifest.pnpm?.overrides ?? {})) {
  if (byName.has(name) && String(range).startsWith("link:")) {
    problems.push(`根 package.json: overrides.${name} = ${range}，会盖掉声明的版本；改用 workspace: 依赖`)
  }
}

if (edges.length > 0) {
  console.table(edges)
}

if (problems.length > 0) {
  console.error("\n依赖写法检查未通过：")
  for (const problem of problems) console.error(`  - ${problem}`)
  console.error("\n开发阶段工程内的包依赖必须写成 workspace:*；发版时由 pnpm pack / pnpm publish 自动改写。")
  process.exit(1)
}

console.log(`依赖写法检查通过：${edges.length} 处工程内依赖全部是 workspace: 协议。`)
