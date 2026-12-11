/**
 * 生成 `src/catalog/ui-sdk.v1.json`。
 *
 * 这份文档给 agent 侧用（进 prompt / 做校验）；渲染器本身直接用 web_core 的
 * `basicCatalog` 实例，函数才有可执行实现。两者由 parity 测试对齐，避免漂移。
 *
 * 用法：pnpm --filter @ui-sdk-a2ui/core catalog:build
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1"

const here = path.dirname(fileURLToPath(import.meta.url))
const target = path.join(here, "..", "src", "catalog", "ui-sdk.v1.json")

const document = basicCatalog.toJson()
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, JSON.stringify(document, null, 2) + "\n", "utf8")

const components = Object.keys(document.components ?? {})
console.log(`wrote ${path.relative(process.cwd(), target)} (${components.length} components, ${Object.keys(document.functions ?? {}).length} functions)`)
