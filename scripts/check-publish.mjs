/**
 * 发布前自检：把两个 A2UI 包真的打一遍，检查 tarball 里的清单。
 *
 * 存在的理由只有一个：`workspace:*` 只有在 `pnpm pack` / `pnpm publish` 时才会被改写成
 * 真实版本号。如果有人用 `npm publish`，或者手改了依赖，发出去的包会带着
 * `workspace:*` 或指向一个不存在的版本。这个脚本在发布前跑一次，把这几件事变成硬失败：
 *
 *   1. name / version / main / types / exports 指向 dist
 *   2. dependencies 里没有 `workspace:` 协议
 *   3. a2ui-vue 对 a2ui-core 的依赖等于 core 的实际版本
 *   4. tarball 里有 dist/*、LICENSE、CHANGELOG，没有 src/
 *   5. dist 里没有入口到不了的产物（陈旧 chunk / 孤儿 .js.map）
 *
 * 第 5 条对应 `0.1.0-beta.1` 的真实事故：esbuild / vite 只写不删，旧构建的两个 chunk
 * 和两个 map 跟着进了包。清理由各包的 `prebuild`（scripts/clean-dist.mjs）负责，
 * 这里只是最后一道断言 —— 所以断言必须按**入口可达性**判断，不能只看文件名前缀：
 * 包可能用 `chunk-XXXX.js`（esbuild），也可能用 `chunks/[name]-[hash].js`（vite），
 * 而且入口 → chunk A → chunk B 这种传递引用不能误判成残留。
 *
 * 用法：pnpm check:publish（会触发每个包的 prepack 构建，约几秒）
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, posix, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// 只认相对说明符：裸包名是 external，不在 tarball 里。
const RELATIVE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"'\n]+)["']/g

/** manifest 里指向 dist 的 js 入口（main / module / exports 任意一层）。 */
export function collectEntryFiles(manifest) {
  const found = new Set()
  const visit = (value) => {
    if (typeof value === "string") {
      if (/^\.\/dist\/.+\.js$/.test(value)) found.add(`package/${value.slice(2)}`)
      return
    }
    if (value !== null && typeof value === "object") {
      for (const item of Object.values(value)) visit(item)
    }
  }
  visit(manifest.main)
  visit(manifest.module)
  visit(manifest.exports)
  return [...found]
}

function relativeSpecifiers(text) {
  const specifiers = []
  for (const match of text.matchAll(RELATIVE_IMPORT)) {
    const specifier = match[1]
    if (specifier.startsWith(".")) specifiers.push(specifier)
  }
  return specifiers
}

/**
 * 从 manifest 的入口出发做可达性遍历，返回入口到不了的 dist 产物。
 *
 * @param {string[]} files    tarball 清单（`package/dist/...`）
 * @param {object}   manifest 包内 package.json
 * @param {(file: string) => string} readFile 按清单路径读文件内容
 * @returns {string[]} 问题描述，空数组表示干净
 */
export function findUnreachableAssets(files, manifest, readFile) {
  const distFiles = files.filter((file) => file.startsWith("package/dist/"))
  const jsFiles = new Set(distFiles.filter((file) => file.endsWith(".js")))
  // Svelte 适配器发布的是 `.svelte` 源文件（由宿主的 vite 插件编译），
  // 组件里的 `import` 同样构成引用边，必须一起遍历，否则 inputs/layout 会被误判成残留。
  const svelteFiles = new Set(distFiles.filter((file) => file.endsWith(".svelte")))
  const sourceFiles = new Set([...jsFiles, ...svelteFiles])

  const reachable = new Set()
  const queue = collectEntryFiles(manifest).filter((file) => sourceFiles.has(file))
  while (queue.length > 0) {
    const file = queue.pop()
    if (reachable.has(file)) continue
    reachable.add(file)
    for (const specifier of relativeSpecifiers(readFile(file))) {
      const target = posix.normalize(posix.join(posix.dirname(file), specifier))
      if (sourceFiles.has(target)) queue.push(target)
      else if (jsFiles.has(`${target}.js`)) queue.push(`${target}.js`)
      else if (svelteFiles.has(`${target}.svelte`)) queue.push(`${target}.svelte`)
      else if (jsFiles.has(`${target}/index.js`)) queue.push(`${target}/index.js`)
    }
  }

  const problems = []
  for (const file of jsFiles) {
    if (!reachable.has(file)) problems.push(`${file}（大小是构建产物，但入口到不了）`)
  }
  for (const file of distFiles.filter((name) => name.endsWith(".js.map"))) {
    const owner = file.slice(0, -".map".length)
    if (!reachable.has(owner)) problems.push(`${file}（对应的 ${owner} 入口到不了或不存在）`)
  }
  return problems
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
  const packages = [
    { dir: "packages/a2ui-core", name: "@ui-sdk-a2ui/core" },
    { dir: "packages/a2ui-vue", name: "@ui-sdk-a2ui/vue", coreDependency: true },
    { dir: "packages/a2ui-react", name: "@ui-sdk-a2ui/react", coreDependency: true },
    { dir: "packages/a2ui-svelte", name: "@ui-sdk-a2ui/svelte", coreDependency: true },
    { dir: "packages/a2ui-solid", name: "@ui-sdk-a2ui/solid", coreDependency: true },
    { dir: "packages/a2ui-angular", name: "@ui-sdk-a2ui/angular", coreDependency: true },
    { dir: "packages/a2ui-web", name: "@ui-sdk-a2ui/web", coreDependency: true },
  ]

  const problems = []
  const summary = []
  const work = mkdtempSync(join(tmpdir(), "a2ui-publish-"))

  function run(command, args, cwd) {
    return execFileSync(command, args, { cwd, encoding: "utf8", shell: true, stdio: ["ignore", "pipe", "pipe"] })
  }

  try {
    for (const pkg of packages) {
      const pkgDir = resolve(root, pkg.dir)
      const outDir = join(work, pkg.name.replace(/[/@]/g, "_"))
      mkdirSync(outDir, { recursive: true })

      // prepack 会先跑 build，拿到的必然是当前产物。
      run("pnpm", ["pack", "--pack-destination", outDir], pkgDir)

      const tarball = readdirSync(outDir).find((file) => file.endsWith(".tgz"))
      if (!tarball) {
        problems.push(`${pkg.name}: pnpm pack 没有产出 tarball`)
        continue
      }
      const tgz = join(outDir, tarball)

      // 整个包解出来：除了 manifest，还要读入口 js 判断产物有没有被引用。
      run("tar", ["-xzf", tgz, "-C", outDir], outDir)
      const manifest = JSON.parse(readFileSync(join(outDir, "package/package.json"), "utf8"))
      const files = run("tar", ["-tzf", tgz], outDir)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)

      const check = (ok, message) => {
        if (!ok) problems.push(`${pkg.name}: ${message}`)
      }

      check(manifest.name === pkg.name, `name 是 ${manifest.name}，期望 ${pkg.name}`)
      check(manifest.main === "./dist/index.js", `main 指向 ${manifest.main}`)
      check(manifest.types === "./dist/index.d.ts", `types 指向 ${manifest.types}`)
      check(
        manifest.exports?.["."]?.default === "./dist/index.js",
        `exports["."].default 指向 ${manifest.exports?.["."]?.default}`,
      )

      for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
        check(!String(range).startsWith("workspace:"), `依赖 ${name} 仍是 ${range}（workspace 协议没被替换）`)
      }

      check(files.includes("package/dist/index.js"), "tarball 里没有 dist/index.js")
      check(files.includes("package/LICENSE"), "tarball 里没有 LICENSE")
      check(files.includes("package/CHANGELOG.md"), "tarball 里没有 CHANGELOG.md")
      check(files.includes("package/docs/llms.txt"), "tarball 里没有 docs/llms.txt（与 driver / 上游 ui-sdk 的约定一致）")
      check(!files.includes("package/llms.txt"), "llms.txt 放在包根了；应放在 docs/ 下")
      check(!files.some((file) => file.startsWith("package/src/")), "tarball 里混进了 src/")

      check(collectEntryFiles(manifest).length > 0, "manifest 里找不到指向 dist 的 js 入口，无法判断产物是否可达")

      const unreachable = findUnreachableAssets(files, manifest, (file) => readFileSync(join(outDir, file), "utf8"))
      check(
        unreachable.length === 0,
        `dist 里有入口到不了的产物（dist 没清空，旧构建残留）：\n      - ${unreachable.join("\n      - ")}`,
      )

      summary.push({
        package: pkg.name,
        version: manifest.version,
        files: files.length,
        core: manifest.dependencies?.["@ui-sdk-a2ui/core"] ?? "",
      })

      if (pkg.coreDependency) {
        const core = summary.find((item) => item.package === "@ui-sdk-a2ui/core")
        const declared = manifest.dependencies?.["@ui-sdk-a2ui/core"]
        check(
          core !== undefined && declared === core.version,
          `对 @ui-sdk-a2ui/core 的依赖是 ${declared ?? "(缺失)"}，core 实际版本是 ${core?.version ?? "(未打包)"}`,
        )
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }

  if (summary.length > 0) {
    console.table(summary)
  }

  if (problems.length > 0) {
    console.error("\n发布自检未通过：")
    for (const problem of problems) console.error(`  - ${problem}`)
    process.exit(1)
  }

  console.log("\n发布自检通过：包名、入口、依赖版本、文件清单都符合预期。")
  console.log("发布顺序：先 @ui-sdk-a2ui/core，再各框架适配器（vue / react / svelte / solid / angular / web，适配器之间顺序无关；一律 pnpm publish）。")
}

// 自测时 `import` 本文件只取 findUnreachableAssets，不该真去打包。
if (process.env.CHECK_PUBLISH_SKIP_MAIN !== "1") main()
