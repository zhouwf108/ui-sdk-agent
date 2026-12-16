import { build } from "esbuild"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * 构建 `dist/node/mcp.mjs`，并把包版本注入成编译期常量。
 *
 * 为什么不在源码里写死版本：`serverInfo.version` 是 MCP 握手的一部分，对外就是
 * 「这是哪个版本在应答」。写死一个常量就等于每次 bump 都可能忘记同步；从
 * `package.json` 读一次再 `--define` 进去，版本只有一个来源。
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))

await build({
  entryPoints: [join(root, "src/mcp.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  outdir: join(root, "dist/node"),
  outExtension: { ".js": ".mjs" },
  define: { __DRIVER_VERSION__: JSON.stringify(version) },
})

console.log(`dist/node/mcp.mjs  @ui-sdk-agent/driver ${version}`)
