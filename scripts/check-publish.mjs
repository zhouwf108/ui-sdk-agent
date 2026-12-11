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
 *
 * 用法：pnpm check:publish（会触发每个包的 prepack 构建，约几秒）
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const packages = [
  { dir: "packages/a2ui-core", name: "@ui-sdk-a2ui/core" },
  { dir: "packages/a2ui-vue", name: "@ui-sdk-a2ui/vue", coreDependency: true },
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

    // 整个包解出来：除了 manifest，还要读入口 js 判断 chunk 有没有被引用。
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

    // esbuild / vite 只写不删：上一次构建残留的 chunk 会一起进包，而入口并不引用它。
    const chunkNames = files
      .filter((file) => /^package\/dist\/(?:.+\/)?chunk-[\w-]+\.js$/.test(file))
      .map((file) => file.slice(file.lastIndexOf("/") + 1))
    const entryText = files
      .filter((file) => /^package\/dist\/(?:.+\/)?[^/]+\.js$/.test(file) && !file.includes("chunk-"))
      .map((file) => readFileSync(join(outDir, file), "utf8"))
      .join("\n")
    const staleChunks = chunkNames.filter((name) => !entryText.includes(name))
    check(
      staleChunks.length === 0,
      `tarball 里有入口未引用的 chunk：${staleChunks.join(", ")}（dist 没清空，旧构建残留）`,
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
console.log("发布顺序：先 @ui-sdk-a2ui/core，再 @ui-sdk-a2ui/vue（用 pnpm publish，不要用 npm publish）。")
