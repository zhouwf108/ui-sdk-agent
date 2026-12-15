/**
 * 真实消费者验证：在仓库外的干净项目里装两个 tarball，然后 import、渲染、类型检查。
 *
 * 和 `check:publish` 的分工：那边检查「tarball 里有什么」，这边检查「装进去能不能用」。
 * 和 demo 的分工：demo 走 workspace 链接（源码/`dist` 都可能是本地状态），这里不继承
 * 任何 workspace 配置、没有任何 `overrides`，完全等价于一个外部使用者：
 *
 *   1. `pnpm pack` 每个包（触发 prepack 构建），拿到即将发布的 tarball
 *   2. 在系统临时目录建项目，用 `file:` 装 tarball + 各框架及其 `@ui-sdk/*` 依赖
 *   3. 断言装进来的 package.json：没有 `workspace:`、适配器对 core 的依赖 == core 版本
 *   4. 用各框架自己的 SSR 入口渲染同一条 surface，确认公开入口在 Node ESM 下真的能跑
 *   5. `vue-tsc` / `tsc --noEmit` 确认 `.d.ts` 对消费者可用
 *
 * 用法：pnpm check:consumer（约 1 分钟，首次会下载依赖）
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const REGISTRY = "https://registry.npmmirror.com"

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
const work = mkdtempSync(join(tmpdir(), "a2ui-consumer-"))
const packs = join(work, "packs")
const project = join(work, "project")
/** 包名 → { file, version }，打包阶段填充，后面的断言要用。 */
const tarballs = {}

function run(command, args, cwd) {
  return execFileSync(command, args, { cwd, encoding: "utf8", shell: true, stdio: ["ignore", "pipe", "pipe"] })
}

function check(ok, message) {
  if (!ok) problems.push(message)
}

try {
  mkdirSync(packs, { recursive: true })
  mkdirSync(project, { recursive: true })

  // 1. 打包
  for (const pkg of packages) {
    const pkgDir = resolve(root, pkg.dir)
    run("pnpm", ["pack", "--pack-destination", packs], pkgDir)
    const tarball = readdirSync(packs).find((file) => file.endsWith(".tgz") && file.includes(pkg.name.split("/")[1]))
    if (!tarball) {
      problems.push(`${pkg.name}: pnpm pack 没有产出 tarball`)
      continue
    }
    tarballs[pkg.name] = {
      file: join(packs, tarball),
      version: JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")).version,
    }
  }

  if (problems.length > 0) throw new Error("打包失败，后续步骤跳过")

  // 2. 干净项目：不继承 workspace，也没有任何 overrides
  const manifestOf = (dir) => JSON.parse(readFileSync(resolve(root, dir, "package.json"), "utf8"))
  const vueHost = manifestOf("packages/a2ui-vue")
  const reactHost = manifestOf("packages/a2ui-react")
  const svelteHost = manifestOf("packages/a2ui-svelte")
  const solidHost = manifestOf("packages/a2ui-solid")
  const angularHost = manifestOf("packages/a2ui-angular")
  const webHost = manifestOf("packages/a2ui-web")
  /** 适配器钉的上游版本：devDependencies 优先（peer 是区间，不适合拿来装）。 */
  const pinner = (host) => (name) => host.devDependencies?.[name] ?? host.dependencies?.[name]
  const pinned = pinner(vueHost)
  const reactPinned = pinner(reactHost)
  const sveltePinned = pinner(svelteHost)
  const solidPinned = pinner(solidHost)
  const angularPinned = pinner(angularHost)
  const webPinned = pinner(webHost)

  const tarballPath = (name) => `file:../packs/${tarballs[name].file.split(/[\\/]/).pop()}`

  // 上游版本取所有适配器里较高的那个。当前六个包都跟随同一条 beta.25 线，取谁都一样；
  // 一旦某个适配器先升到更高的小版本，这里仍然按较高的装，避免宿主拿到低于适配器要求的 core。
  const newest = (versions) =>
    versions
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
      .pop()
  const upstreamCore = newest([
    pinned("@ui-sdk/core"),
    reactPinned("@ui-sdk/core"),
    sveltePinned("@ui-sdk/core"),
    solidPinned("@ui-sdk/core"),
    angularPinned("@ui-sdk/core"),
    webPinned("@ui-sdk/core"),
  ])

  writeFileSync(
    join(project, "package.json"),
    JSON.stringify(
      {
        name: "a2ui-consumer-check",
        private: true,
        type: "module",
        dependencies: {
          "@ui-sdk-a2ui/core": tarballPath("@ui-sdk-a2ui/core"),
          "@ui-sdk-a2ui/vue": tarballPath("@ui-sdk-a2ui/vue"),
          "@ui-sdk-a2ui/react": tarballPath("@ui-sdk-a2ui/react"),
          "@ui-sdk-a2ui/svelte": tarballPath("@ui-sdk-a2ui/svelte"),
          "@ui-sdk-a2ui/solid": tarballPath("@ui-sdk-a2ui/solid"),
          "@ui-sdk-a2ui/angular": tarballPath("@ui-sdk-a2ui/angular"),
          "@ui-sdk-a2ui/web": tarballPath("@ui-sdk-a2ui/web"),
          "@ui-sdk/core": upstreamCore,
          "@ui-sdk/vue": pinned("@ui-sdk/vue"),
          "@ui-sdk/react": reactPinned("@ui-sdk/react"),
          "@ui-sdk/svelte": sveltePinned("@ui-sdk/svelte"),
          "@ui-sdk/solid": solidPinned("@ui-sdk/solid"),
          "@ui-sdk/angular": angularPinned("@ui-sdk/angular"),
          "@ui-sdk/web": webPinned("@ui-sdk/web"),
          vue: pinned("vue"),
          react: reactPinned("react"),
          "react-dom": reactPinned("react-dom"),
          svelte: sveltePinned("svelte"),
          "solid-js": solidPinned("solid-js"),
          "@solidjs/web": solidPinned("@solidjs/web"),
          "@angular/core": angularPinned("@angular/core"),
          "@angular/common": angularPinned("@angular/common"),
          "@angular/platform-browser": angularPinned("@angular/platform-browser"),
          rxjs: angularPinned("rxjs"),
          tslib: angularPinned("tslib"),
        },
        devDependencies: {
          typescript: pinned("typescript"),
          "vue-tsc": pinned("vue-tsc"),
          "@types/react": reactPinned("@types/react"),
          "@types/react-dom": reactPinned("@types/react-dom"),
        },
      },
      null,
      2,
    ),
  )

  install()
  verifyInstalled()
  verifyRuntimeVue()
  verifyRuntimeReact()
  verifyTypesVue()
  verifyTypesReact()
  verifyTypesSolid()
  verifyTypesAngular()
  verifyTypesWeb()
  console.log(
    "Svelte / Solid / Angular / Web Components 消费者验证说明：四者的 dist 都需要各自的构建链才能在运行时生效 ——\n" +
      "  Svelte 转发 `.svelte` 源文件（由宿主的 vite-plugin-svelte 编译），\n" +
      "  Solid 依赖 @solidjs/web 的 client 条件（Node 条件解析到 server 构建，客户端 API 不可用），\n" +
      "  Angular 上游 @ui-sdk/angular 发布的是 partial 声明，需要 Angular Linker（CLI / Analog 构建会自动处理），\n" +
      "  Web Components 入口会注册 <ui-*> 自定义元素并触碰 DOM 全局，只能在浏览器/jsdom 里跑。\n" +
      "  workspace 场景由各自 demo 的消费者测试覆盖（真实编译并用 dist 渲染），\n" +
      "  tarball 场景在 check:publish 里校验清单、入口与可达性。",
  )
} finally {
  rmSync(work, { recursive: true, force: true })
}

if (problems.length > 0) {
  console.error("\n消费者验证未通过：")
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log("\n消费者验证通过：tarball 装得进、跑得起来、类型可用。")

function install() {
  const args = ["install", "--no-audit", "--no-fund", "--ignore-scripts", "--registry", REGISTRY]
  try {
    run("npm", args, project)
  } catch (error) {
    // 镜像没有这个版本时（刚发布的 beta 常见），退回官方源再试一次
    console.warn("npm install 用镜像失败，改用官方源重试……")
    run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts"], project)
  }
}

function readInstalled(name) {
  const file = join(project, "node_modules", ...name.split("/"), "package.json")
  if (!existsSync(file)) {
    problems.push(`node_modules 里没有 ${name}`)
    return null
  }
  return JSON.parse(readFileSync(file, "utf8"))
}

function verifyInstalled() {
  for (const pkg of packages) {
    const manifest = readInstalled(pkg.name)
    if (!manifest) continue

    check(manifest.version === tarballs[pkg.name].version, `${pkg.name}: 装进来的是 ${manifest.version}，打包的是 ${tarballs[pkg.name].version}`)
    check(
      manifest.exports?.["."]?.default === "./dist/index.js",
      `${pkg.name}: exports["."].default 是 ${manifest.exports?.["."]?.default}`,
    )
    check(existsSync(join(project, "node_modules", ...pkg.name.split("/"), "dist/index.js")), `${pkg.name}: 没有 dist/index.js`)
    check(existsSync(join(project, "node_modules", ...pkg.name.split("/"), "docs/llms.txt")), `${pkg.name}: 没有 docs/llms.txt`)
    check(!existsSync(join(project, "node_modules", ...pkg.name.split("/"), "src")), `${pkg.name}: 混进了 src/`)

    for (const [dep, range] of Object.entries(manifest.dependencies ?? {})) {
      check(!String(range).startsWith("workspace:"), `${pkg.name}: 依赖 ${dep} 仍是 ${range}`)
    }
  }

  const core = tarballs["@ui-sdk-a2ui/core"]
  for (const pkg of packages.filter((entry) => entry.coreDependency)) {
    const adapter = readInstalled(pkg.name)
    check(
      adapter?.dependencies?.["@ui-sdk-a2ui/core"] === core.version,
      `${pkg.name} 对 core 的依赖是 ${adapter?.dependencies?.["@ui-sdk-a2ui/core"] ?? "(缺失)"}，core 实际版本是 ${core.version}`,
    )
  }
}

function verifyRuntimeVue() {
  writeFileSync(
    join(project, "smoke.mjs"),
    `import { createSSRApp, defineComponent, h } from "vue"
import { renderToString } from "vue/server-renderer"
import { A2uiSurface, createA2ui, UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/vue"

const a2ui = createA2ui()
const App = defineComponent({ setup: () => () => h(A2uiSurface, { surfaceId: "main" }) })
const app = createSSRApp(App)
app.use(a2ui)

a2ui.process({
  version: "1.0",
  createSurface: {
    surfaceId: "main",
    catalogId: UI_SDK_CATALOG_ID,
    dataModel: {},
    components: [
      { id: "root", component: "Column", children: ["title"] },
      { id: "title", component: "Text", text: "消费者验证通过" },
    ],
  },
})

const html = await renderToString(app)
a2ui.store.dispose()

if (!html.includes("data-a2ui-surface")) throw new Error("没有渲染出 surface 外壳：" + html)
if (!html.includes("消费者验证通过")) throw new Error("没有渲染出 Text 内容：" + html)
console.log("SSR 渲染通过：" + html.replace(/\\s+/g, " ").trim().slice(0, 120))
`,
  )

  try {
    const output = run("node", ["smoke.mjs"], project).trim()
    console.log(output)
  } catch (error) {
    problems.push(`SSR 渲染失败：${tail(error)}`)
  }
}

function verifyRuntimeReact() {
  writeFileSync(
    join(project, "smoke-react.mjs"),
    `import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { A2uiSurface, createA2ui, UI_SDK_CATALOG_ID } from "@ui-sdk-a2ui/react"

const a2ui = createA2ui()
a2ui.process({
  version: "1.0",
  createSurface: {
    surfaceId: "main",
    catalogId: UI_SDK_CATALOG_ID,
    dataModel: {},
    components: [
      { id: "root", component: "Column", children: ["title"] },
      { id: "title", component: "Text", text: "消费者验证通过" },
    ],
  },
})

const html = renderToString(
  createElement(a2ui.Provider, null, createElement(A2uiSurface, { surfaceId: "main" })),
)
a2ui.store.dispose()

if (!html.includes("data-a2ui-surface")) throw new Error("没有渲染出 surface 外壳：" + html)
if (!html.includes("消费者验证通过")) throw new Error("没有渲染出 Text 内容：" + html)
console.log("React SSR 渲染通过：" + html.replace(/\\s+/g, " ").trim().slice(0, 120))
`,
  )

  try {
    const output = run("node", ["smoke-react.mjs"], project).trim()
    console.log(output)
  } catch (error) {
    problems.push(`React SSR 渲染失败：${tail(error)}`)
  }
}

function verifyTypesVue() {
  writeFileSync(
    join(project, "consumer.ts"),
    `import { createA2ui, A2uiSurface } from "@ui-sdk-a2ui/vue"
import type { A2uiAction, A2uiMessage, CreateA2uiOptions } from "@ui-sdk-a2ui/vue"

const options: CreateA2uiOptions = {
  onAction: (action: A2uiAction) => void action.name,
}
const renderer = createA2ui(options)
const messages: A2uiMessage[] = []
renderer.process(messages)

void A2uiSurface
`,
  )

  writeFileSync(
    join(project, "tsconfig.vue.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          lib: ["ES2022", "DOM"],
          strict: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ["consumer.ts"],
      },
      null,
      2,
    ),
  )

  try {
    run("node", ["node_modules/vue-tsc/bin/vue-tsc.js", "--noEmit", "-p", "tsconfig.vue.json"], project)
    console.log("Vue 类型检查通过：公开 .d.ts 对消费者可用。")
  } catch (error) {
    problems.push(`Vue 类型检查失败：${tail(error)}`)
  }
}

function verifyTypesReact() {
  writeFileSync(
    join(project, "consumer-react.tsx"),
    `import { createElement } from "react"
import { createA2ui, A2uiSurface } from "@ui-sdk-a2ui/react"
import type { A2uiAction, A2uiMessage, A2uiNodeProps, CreateA2uiOptions } from "@ui-sdk-a2ui/react"

const options: CreateA2uiOptions = {
  onAction: (action: A2uiAction) => void action.name,
}
const renderer = createA2ui(options)
const messages: A2uiMessage[] = []
renderer.process(messages)

// Provider + A2uiSurface 是公开入口，必须能在 JSX 里直接用
const tree = createElement(renderer.Provider, null, createElement(A2uiSurface, { surfaceId: "main" }))
void tree

// 自定义组件的 props 类型要能落到 A2uiNodeProps
export function probe(props: A2uiNodeProps) {
  return props.node.id
}
`,
  )

  writeFileSync(
    join(project, "tsconfig.react.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          lib: ["ES2022", "DOM"],
          jsx: "react-jsx",
          strict: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ["consumer-react.tsx"],
      },
      null,
      2,
    ),
  )

  try {
    run("node", ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.react.json"], project)
    console.log("React 类型检查通过：公开 .d.ts 对消费者可用。")
  } catch (error) {
    problems.push(`React 类型检查失败：${tail(error)}`)
  }
}

function verifyTypesSolid() {
  writeFileSync(
    join(project, "consumer-solid.tsx"),
    `import { A2uiSurface, createA2ui } from "@ui-sdk-a2ui/solid"
import type { A2uiAction, A2uiMessage, CreateA2uiOptions } from "@ui-sdk-a2ui/solid"

const options: CreateA2uiOptions = {
  onAction: (action: A2uiAction) => void action.name,
}
const renderer = createA2ui(options)
const messages: A2uiMessage[] = []
renderer.process(messages)

const tree = () => (
  <renderer.Provider>
    <A2uiSurface surfaceId="main" />
  </renderer.Provider>
)
void tree
`,
  )

  writeFileSync(
    join(project, "tsconfig.solid.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          lib: ["ES2022", "DOM"],
          jsx: "preserve",
          jsxImportSource: "@solidjs/web",
          strict: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ["consumer-solid.tsx"],
      },
      null,
      2,
    ),
  )

  try {
    run("node", ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.solid.json"], project)
    console.log("Solid 类型检查通过：公开 .d.ts 对消费者可用。")
  } catch (error) {
    problems.push(`Solid 类型检查失败：${tail(error)}`)
  }
}

function verifyTypesAngular() {
  writeFileSync(
    join(project, "consumer-angular.ts"),
    `import { A2uiSurface, createA2ui, provideA2ui } from "@ui-sdk-a2ui/angular"
import type { A2uiAction, CreateA2uiOptions } from "@ui-sdk-a2ui/angular"

const options: CreateA2uiOptions = {
  onAction: (action: A2uiAction) => void action.name,
}
const renderer = createA2ui(options)
const providers = provideA2ui(renderer)
void providers
void A2uiSurface
`,
  )

  writeFileSync(
    join(project, "tsconfig.angular.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          lib: ["ES2022", "DOM"],
          strict: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ["consumer-angular.ts"],
      },
      null,
      2,
    ),
  )

  try {
    run("node", ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.angular.json"], project)
    console.log("Angular 类型检查通过：公开 .d.ts 对消费者可用。")
  } catch (error) {
    problems.push(`Angular 类型检查失败：${tail(error)}`)
  }
}

function verifyTypesWeb() {
  writeFileSync(
    join(project, "consumer-web.ts"),
    `import { createA2ui, defineA2uiSurfaceElement } from "@ui-sdk-a2ui/web"
import type { A2uiAction, A2uiMessage, CreateA2uiOptions } from "@ui-sdk-a2ui/web"

const options: CreateA2uiOptions = {
  onAction: (action: A2uiAction) => void action.name,
}
const renderer = createA2ui(options)
const messages: A2uiMessage[] = []
renderer.process(messages)

// 纯 HTML 页面用：注册 <a2ui-surface>，不需要任何框架运行时
const surface = renderer.createSurface("main")
void surface
void defineA2uiSurfaceElement
`,
  )

  writeFileSync(
    join(project, "tsconfig.web.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          strict: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ["consumer-web.ts"],
      },
      null,
      2,
    ),
  )

  try {
    run("node", ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.web.json"], project)
    console.log("Web Components 类型检查通过：公开 .d.ts 对消费者可用。")
  } catch (error) {
    problems.push(`Web Components 类型检查失败：${tail(error)}`)
  }
}

function tail(error) {
  const text = `${error.stdout ?? ""}${error.stderr ?? ""}`.trim() || String(error.message ?? error)
  return text.split(/\r?\n/).slice(-12).join("\n")
}
