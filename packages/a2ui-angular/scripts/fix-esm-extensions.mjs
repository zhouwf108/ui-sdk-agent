/**
 * 给 ngc 产物里的相对裸导入补上 `.js` 扩展名。
 *
 * `ngc` 输出的是 bundler 友好、Node ESM 不友好的写法（`from "./install"`）。
 * 打包进 Angular 应用时没问题，但 `import "@ui-sdk-a2ui/angular"` 在 Node ESM 下会
 * `ERR_MODULE_NOT_FOUND` —— 消费者验证（scripts/check-consumer.mjs）会真的在 Node 里
 * 加载入口，所以这里把扩展名补齐：只改以 `.` 开头、且本身没有扩展名的说明符。
 *
 * 幂等：已经带 `.js` 的不会被重复处理。
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, extname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const dist = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist")

const SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.\.?\/[^"']+)\2/g

function walk(dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) files.push(...walk(full))
    else if (full.endsWith(".js")) files.push(full)
  }
  return files
}

let changed = 0
for (const file of walk(dist)) {
  const source = readFileSync(file, "utf8")
  const next = source.replace(SPECIFIER, (match, prefix, quote, specifier) => {
    if (extname(specifier)) return match
    return `${prefix}${quote}${specifier}.js${quote}`
  })
  if (next !== source) {
    writeFileSync(file, next)
    changed += 1
  }
}

console.log(`ngc 产物扩展名修正：${changed} 个文件`)
