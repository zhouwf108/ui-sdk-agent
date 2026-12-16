import { Catalog, V10_STANDARD_DEFS } from "./adapter"
import type { ComponentRegistry } from "./registry"
import type { A2uiComponentSchema } from "./types"

/**
 * 自定义 catalog 的构建：`组件定义 → 1.0 catalog 文档 → Catalog 实例`。
 *
 * 边界（有意为之）：这里**不做** TS 类型 → JSON Schema 的推导。组件属性一律由调用方
 * 显式写成 JSON Schema 片段，或引用协议自带的 `common_types.json#/$defs/...`。
 * 一旦开始推导，就是在自制 DSL：报错栈、schema 兼容性、跟协议演进的同步都会失控。
 *
 * 拼装只负责协议规定的样板：组件的 `component: { const }`、函数的 `@call` + `args` 信封。
 * 拼完立刻交给 web_core 的 `Catalog.fromJson()` 做一次真校验，并按协议补齐 `$defs`
 * 与联合类型——所以我们从不让"看起来对"的文档流出去。
 */

const JSON_SCHEMA_DIALECT = "https://json-schema.org/draft/2020-12/schema"
const DEFAULT_PROTOCOL_VERSION = "1.0"
/** A2UI 1.0 起组件名、函数名、参数名都必须是 UAX #31 标识符。 */
const IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u

/** catalog 里的一个组件。属性用 JSON Schema 片段描述，`component` 键由本函数注入。 */
export interface A2uiCatalogComponentSpec {
  /** payload 里的 `component` 值，如 `"CostCenterPicker"`。 */
  name: string
  description?: string
  /** 组件自身属性（**不含** `component`）。 */
  properties?: Record<string, unknown>
  /** 除 `component` 之外必填的属性名。 */
  required?: readonly string[]
  /** 需要封闭属性集时传 `false`；不传则不写，与 basic catalog 一致。 */
  unevaluatedProperties?: boolean
}

/** catalog 里的一个函数。只写参数，`@call` / `args` 信封由本函数注入。 */
export interface A2uiCatalogFunctionSpec {
  /** 表达式里的函数名，如 `"formatCostCenter"`。 */
  name: string
  description?: string
  /** 返回类型标记：`string` / `number` / `boolean` / `validationResult` / `void` / `any`。 */
  returnType?: string
  args?: {
    properties?: Record<string, unknown>
    required?: readonly string[]
  }
}

export interface A2uiCatalogSpec {
  /** 必须是稳定 URL 或稳定标识：agent 侧按它生成 `createSurface.catalogId`。 */
  id: string
  protocolVersion?: string
  title?: string
  description?: string
  /** 给模型看的用法说明，会随 catalog 文档一起进 prompt。 */
  instructions?: string
  components: readonly A2uiCatalogComponentSpec[]
  functions?: readonly A2uiCatalogFunctionSpec[]
}

export interface A2uiDefinedCatalog {
  readonly id: string
  /** 1.0 catalog 文档，可直接写进文件、塞进 prompt 或作为 `inlineCatalogs` 发给 agent。 */
  toJson(): Record<string, unknown>
  /** 交给 `store.addCatalog()` / `new A2uiSurfaceStore({ catalogs })` 的实例。 */
  toCatalog(): Catalog<any, any>
}

const PROTOCOL_DEF_PREFIX = "common_types.json#/$defs/"

/**
 * 静态检查 `$ref`。
 *
 * 为什么必须自己查：web_core 对解析不到的 `$ref` 是宽容的——把它当成"无类型属性"，
 * 既不报错也不警告。实测一个写成 `NoSuchDef` 的 ref，`Catalog.fromJson()`、
 * `component.schema`、`validationSchema`、乃至真的渲染一遍都不报错，属性悄悄变成 any。
 * 这种错只会以"校验失效"的形式出现在很久以后，所以在这里拦。
 */
function assertRefsResolvable(value: unknown, where: string): void {
  if (Array.isArray(value)) {
    for (const item of value) assertRefsResolvable(item, where)
    return
  }
  if (!value || typeof value !== "object") return

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (key === "$ref") {
      if (typeof child !== "string") throw new TypeError(`${where}：$ref 必须是字符串`)
      if (child.startsWith(PROTOCOL_DEF_PREFIX)) {
        const name = child.slice(PROTOCOL_DEF_PREFIX.length)
        if (!(name in V10_STANDARD_DEFS)) {
          const available = Object.keys(V10_STANDARD_DEFS).sort().join("、")
          throw new TypeError(`${where}：$ref "${child}" 指向的协议定义 ${name} 不存在。可用：${available}`)
        }
      } else if (child.startsWith("#/$defs/")) {
        throw new TypeError(
          `${where}：不支持本地 "#/$defs/..." 引用。自定义 catalog 里请直接内联 schema，或引用 common_types.json#/$defs/...`,
        )
      } else {
        throw new TypeError(
          `${where}：不支持的 $ref "${child}"，只接受 common_types.json#/$defs/<name> 或内联 schema`,
        )
      }
      continue
    }
    assertRefsResolvable(child, where)
  }
}

function assertIdentifier(name: unknown, where: string): string {
  if (typeof name !== "string" || name.length === 0) {
    throw new TypeError(`${where}：名字必须是非空字符串`)
  }
  if (!IDENTIFIER.test(name)) {
    throw new TypeError(
      `${where}："${name}" 不是 UAX #31 标识符。A2UI 1.0 起组件名/函数名/参数名只能由字母、数字、下划线组成且不以数字开头（用 my_fn，不要用 my-fn 或 a.b）`,
    )
  }
  return name
}

function normalizeComponent(spec: A2uiCatalogComponentSpec, catalogId: string): Record<string, unknown> {
  const name = spec.name
  const properties = spec.properties ?? {}
  assertRefsResolvable(properties, `defineCatalog(${catalogId}) 组件 ${name}`)
  if ("component" in properties) {
    throw new TypeError(
      `defineCatalog(${catalogId})：组件 ${name} 的 properties 不要自己写 "component" 键，它由 defineCatalog 注入 { const: "${name}" }`,
    )
  }
  if (spec.required?.includes("component")) {
    throw new TypeError(`defineCatalog(${catalogId})：组件 ${name} 的 required 不要包含 "component"`)
  }

  return {
    type: "object",
    ...(spec.description === undefined ? {} : { description: spec.description }),
    properties: { component: { const: name }, ...properties },
    required: ["component", ...(spec.required ?? [])],
    ...(spec.unevaluatedProperties === undefined
      ? {}
      : { unevaluatedProperties: spec.unevaluatedProperties }),
  }
}

function normalizeFunction(spec: A2uiCatalogFunctionSpec, catalogId: string): Record<string, unknown> {
  const name = assertIdentifier(spec.name, `defineCatalog(${catalogId}) 函数名`)
  const argProps = spec.args?.properties ?? {}
  for (const arg of Object.keys(argProps)) {
    assertIdentifier(arg, `defineCatalog(${catalogId}) 函数 ${name} 的参数名`)
  }
  assertRefsResolvable(argProps, `defineCatalog(${catalogId}) 函数 ${name} 的参数`)

  return {
    type: "object",
    ...(spec.description === undefined ? {} : { description: spec.description }),
    ...(spec.returnType === undefined ? {} : { returnType: spec.returnType }),
    properties: {
      "@call": { const: name },
      args: {
        type: "object",
        properties: argProps,
        ...(spec.args?.required?.length ? { required: [...spec.args.required] } : {}),
        unevaluatedProperties: false,
      },
    },
    required: ["@call", "args"],
  }
}

/**
 * 声明一份自定义 catalog。
 *
 * ```ts
 * const catalog = defineCatalog({
 *   id: "https://example.com/catalogs/hr.json",
 *   components: [
 *     {
 *       name: "CostCenterPicker",
 *       description: "业务系统的成本中心选择器",
 *       properties: {
 *         label: { type: "string" },
 *         value: { $ref: "common_types.json#/$defs/DynamicString" },
 *       },
 *       required: ["label"],
 *     },
 *   ],
 * })
 *
 * store.addCatalog(catalog.toCatalog())
 * store.getRendererCapabilities({ includeInlineCatalogs: true }) // agent 从这儿认识它
 * ```
 */
export function defineCatalog(spec: A2uiCatalogSpec): A2uiDefinedCatalog {
  if (typeof spec.id !== "string" || spec.id.length === 0) {
    throw new TypeError("defineCatalog：id 必填（建议用稳定 URL）")
  }
  if (spec.components.length === 0) {
    throw new TypeError(`defineCatalog(${spec.id})：至少要声明一个组件`)
  }

  const components: Record<string, unknown> = {}
  for (const component of spec.components) {
    const name = assertIdentifier(component.name, `defineCatalog(${spec.id}) 组件名`)
    if (components[name]) throw new TypeError(`defineCatalog(${spec.id})：组件 ${name} 重复声明`)
    components[name] = normalizeComponent(component, spec.id)
  }

  const functions: Record<string, unknown> = {}
  for (const fn of spec.functions ?? []) {
    const name = assertIdentifier(fn.name, `defineCatalog(${spec.id}) 函数名`)
    if (functions[name]) throw new TypeError(`defineCatalog(${spec.id})：函数 ${name} 重复声明`)
    functions[name] = normalizeFunction(fn, spec.id)
  }

  const document: Record<string, unknown> = {
    $schema: JSON_SCHEMA_DIALECT,
    $id: spec.id,
    protocolVersion: spec.protocolVersion ?? DEFAULT_PROTOCOL_VERSION,
    ...(spec.title === undefined ? {} : { title: spec.title }),
    ...(spec.description === undefined ? {} : { description: spec.description }),
    catalogId: spec.id,
    ...(spec.instructions === undefined ? {} : { instructions: spec.instructions }),
    components,
    ...(Object.keys(functions).length === 0 ? {} : { functions }),
  }

  // 交给 web_core 做真校验：拼错一个 `$ref`、漏一个 `const`，在这里就炸，不会等到渲染现场。
  const catalog = Catalog.fromJson(document, spec.protocolVersion ?? DEFAULT_PROTOCOL_VERSION, spec.id)
  const json = catalog.toJson()

  return {
    id: catalog.id,
    toJson: () => json,
    toCatalog: () => catalog,
  }
}

/**
 * 从渲染器注册表生成 catalog。
 *
 * 注册表里的组件必须带 `schema`：缺了就抛错并列出名字。静默跳过会产出一份"少几个组件"
 * 的 catalog，agent 据此生成的 payload 到了渲染侧又会被白名单拒掉，两头都难查。
 */
export function catalogFromRegistry(
  registry: ComponentRegistry,
  spec: Omit<A2uiCatalogSpec, "components">,
): A2uiDefinedCatalog {
  const missing: string[] = []
  const components: A2uiCatalogComponentSpec[] = []

  for (const name of registry.names) {
    const definition = registry.get(name)
    const schema: A2uiComponentSchema | undefined = definition?.schema
    if (!schema) {
      missing.push(name)
      continue
    }
    components.push({ name, ...schema })
  }

  if (missing.length > 0) {
    throw new TypeError(
      `catalogFromRegistry(${spec.id})：组件缺少 schema，无法写进 catalog：${missing.join("、")}。` +
        `请给 defineA2uiComponent({ name, component, schema }) 补上 schema（JSON Schema 片段，不做类型推导）`,
    )
  }

  return defineCatalog({ ...spec, components })
}

function componentNamesOf(catalog: A2uiDefinedCatalog | Catalog<any, any>): string[] {
  if (catalog instanceof Catalog) return [...catalog.components.keys()]
  const components = (catalog.toJson().components ?? {}) as Record<string, unknown>
  return Object.keys(components)
}

/**
 * 启动自检：catalog 声明的组件名与渲染器注册表必须一一对应。
 *
 * 两种漂移都会在这里被点名：
 * - catalog 有、注册表没有 → agent 会生成一个渲染不了的组件；
 * - 注册表有、catalog 没有 → 组件永远收不到 payload，等于死代码。
 */
export function assertCatalogMatchesRegistry(
  catalog: A2uiDefinedCatalog | Catalog<any, any>,
  registry: ComponentRegistry,
): void {
  const declared = componentNamesOf(catalog)
  const registered = registry.names
  const declaredSet = new Set(declared)
  const registeredSet = new Set(registered)

  const unrenderable = declared.filter((name) => !registeredSet.has(name))
  const undeclared = registered.filter((name) => !declaredSet.has(name))

  if (unrenderable.length === 0 && undeclared.length === 0) return

  const details: string[] = []
  if (unrenderable.length > 0) details.push(`catalog 声明了但注册表没有：${unrenderable.join("、")}`)
  if (undeclared.length > 0) details.push(`注册表有但 catalog 没声明：${undeclared.join("、")}`)
  throw new TypeError(`catalog 与渲染器注册表不一致（${details.join("；")}）`)
}
