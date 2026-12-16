import { V10_STANDARD_DEFS } from "./adapter"
import { uiSdkCatalog } from "./catalog/catalog"

/**
 * 七端契约表（B3-lite）。
 *
 * 表本身不手抄：它从**解析后的** basic catalog（`uiSdkCatalog.toJson()`）推导，
 * 展开 `allOf` / `oneOf` 与 `common_types.json#/$defs/...` 之后得出每个组件声明的属性、
 * 枚举取值与必填项。上游把 `@a2ui/web_core` 升一个版本、basic catalog 多一个属性，
 * 这里就会跟着变 —— 六个适配器各自的契约测试随即失败，直到有人真的处理它。
 *
 * 这一层能抓的是「属性漏了 / 名字不一致」；抓不到「属性读到了但映射错了」，
 * 也抓不到纯视觉差异（颜色、聚焦描边属于 `@ui-sdk/*` 部件自己的 CSS）。
 */

type JsonSchema = Record<string, unknown>

export interface A2uiComponentContract {
  /** catalog 声明的属性名（不含 `component`），已展开 `allOf` / `$ref`。 */
  props: readonly string[]
  /** 带 `enum` 约束的属性和它的取值。 */
  enums: Readonly<Record<string, readonly string[]>>
  /** 必填属性（不含 `component`）。 */
  required: readonly string[]
}

/**
 * 由 core 的通用 helper 处理、不属于「某个适配器自己的映射」的属性。
 *
 * - `weight` → `weightStyle()` / `withWeight()` 算成 flex-grow；
 * - `child` / `children` → `childNodeOf()` / `childNodesOf()` 解析成 `ComponentNode`；
 * - `align` / `justify` / `direction` → `stackStyle()` / `listStyle()` 算成 flex 样式；
 * - `@checks` → 校验结果经 `validationOf()` 进 `invalid` / 错误文案。
 *
 * 适配器的职责是把这些 helper 的产物接到自己的部件上，所以不必逐个声明它们。
 */
export const CONTRACT_COMMON_PROPS: readonly string[] = [
  "weight",
  "child",
  "children",
  "align",
  "justify",
  "direction",
  "@checks",
]

function resolveRef(ref: string, localDefs: JsonSchema): JsonSchema | undefined {
  const [file, pointer = ""] = ref.split("#")
  const name = pointer.replace(/^\/\$defs\//, "")
  if (!name) return undefined
  if (file === "common_types.json") return V10_STANDARD_DEFS[name] as JsonSchema | undefined
  if (file === "") return localDefs[name] as JsonSchema | undefined
  return undefined
}

function enumsOf(schema: JsonSchema | undefined, localDefs: JsonSchema, depth = 0): string[] {
  if (!schema || depth > 6) return []
  if (typeof schema.$ref === "string") return enumsOf(resolveRef(schema.$ref, localDefs), localDefs, depth + 1)

  const out: string[] = []
  if (Array.isArray(schema.enum)) out.push(...schema.enum.map(String))
  for (const key of ["oneOf", "anyOf", "allOf"]) {
    if (!Array.isArray(schema[key])) continue
    for (const item of schema[key] as JsonSchema[]) out.push(...enumsOf(item, localDefs, depth + 1))
  }
  return out
}

function collect(
  schema: JsonSchema | undefined,
  localDefs: JsonSchema,
  props: Map<string, Set<string>>,
  required: Set<string>,
  depth = 0,
): void {
  if (!schema || depth > 6) return
  if (typeof schema.$ref === "string") {
    collect(resolveRef(schema.$ref, localDefs), localDefs, props, required, depth + 1)
  }
  for (const key of ["oneOf", "anyOf", "allOf"]) {
    if (!Array.isArray(schema[key])) continue
    for (const item of schema[key] as JsonSchema[]) collect(item, localDefs, props, required, depth + 1)
  }
  if (Array.isArray(schema.required)) {
    for (const name of schema.required as string[]) if (name !== "component") required.add(name)
  }
  for (const [name, raw] of Object.entries((schema.properties ?? {}) as Record<string, JsonSchema>)) {
    if (name === "component") continue
    const set = props.get(name) ?? new Set<string>()
    for (const value of enumsOf(raw, localDefs)) set.add(value)
    props.set(name, set)
  }
}

function buildContract(): Readonly<Record<string, A2uiComponentContract>> {
  const document = uiSdkCatalog.toJson() as {
    components?: Record<string, JsonSchema>
    $defs?: JsonSchema
  }
  const localDefs = (document.$defs ?? {}) as JsonSchema
  const table: Record<string, A2uiComponentContract> = {}

  for (const [name, schema] of Object.entries(document.components ?? {})) {
    const props = new Map<string, Set<string>>()
    const required = new Set<string>()
    collect(schema, localDefs, props, required)
    table[name] = {
      props: [...props.keys()].sort(),
      enums: Object.fromEntries(
        [...props].filter(([, values]) => values.size > 0).map(([key, values]) => [key, [...values].sort()]),
      ),
      required: [...required].sort(),
    }
  }
  return table
}

/** `组件名 → 契约`。由 basic catalog 推导，随上游升级自动变化。 */
export const componentContract: Readonly<Record<string, A2uiComponentContract>> = buildContract()

/**
 * 校验一个适配器的「属性映射声明」与契约表一致。
 *
 * `mapped` 只写该适配器**自己**读的属性（通用属性由 `CONTRACT_COMMON_PROPS` 排除）。
 * 三类漂移都会点名：
 * - catalog 声明了但适配器没声明 → 这个属性可能根本没接到部件上；
 * - 适配器声明了但 catalog 没有 → 拼错名字，或上游删了这个属性；
 * - 把通用属性也声明进来 → 说明作者没看懂分层，容易掩盖真正的缺口。
 */
export function assertComponentContract(
  adapter: string,
  mapped: Readonly<Record<string, readonly string[]>>,
  names: readonly string[],
): void {
  const problems: string[] = []
  const declaredNames = names.filter((name) => !name.startsWith("@")).sort()
  const contractNames = Object.keys(componentContract).sort()

  const missing = contractNames.filter((name) => !declaredNames.includes(name))
  const unknown = declaredNames.filter((name) => !contractNames.includes(name))
  if (missing.length > 0) problems.push(`适配器没有这些组件：${missing.join("、")}`)
  if (unknown.length > 0) problems.push(`catalog 里没有这些组件：${unknown.join("、")}`)

  const common = new Set(CONTRACT_COMMON_PROPS)
  for (const name of declaredNames) {
    const contract = componentContract[name]
    if (!contract) continue
    const own = (mapped[name] ?? []).filter((prop) => Boolean(prop))
    const ownSet = new Set(own)

    const redundant = own.filter((prop) => common.has(prop))
    if (redundant.length > 0) {
      problems.push(`${name}：${redundant.join("、")} 是通用属性，由 core 的 helper 处理，不必声明`)
    }

    const undeclared = contract.props.filter((prop) => !common.has(prop) && !ownSet.has(prop))
    if (undeclared.length > 0) {
      problems.push(`${name}：catalog 声明了 ${undeclared.join("、")}，适配器没有声明映射`)
    }

    const extra = own.filter((prop) => !contract.props.includes(prop))
    if (extra.length > 0) {
      problems.push(`${name}：适配器声明了 ${extra.join("、")}，catalog 里没有这个属性`)
    }
  }

  if (problems.length > 0) {
    throw new TypeError(`${adapter} 的属性映射与 A2UI basic catalog 契约不一致：\n- ${problems.join("\n- ")}`)
  }
}
