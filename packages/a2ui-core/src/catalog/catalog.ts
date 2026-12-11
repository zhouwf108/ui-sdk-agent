import { AgentFunction, basicCatalog } from "../adapter"
import type { Catalog, FunctionImplementation } from "../adapter"

/**
 * 本包实现的 catalog 就是 A2UI 官方的 basic catalog（18 个组件 + 14 个函数），
 * 只是把每个组件换成了 `@ui-sdk/vue` 的部件。
 *
 * 因此 `catalogId` 沿用官方 id：agent 侧按 basic catalog 生成的 JSON 可以直接投递过来，
 * 不需要我们先"翻译"一份私有 schema。额外能力（Select / Combobox / Toast …）
 * 走 `defineA2uiComponent` 的派生 catalog，见 v0.2 计划。
 */
export const UI_SDK_CATALOG_ID: string = basicCatalog.id

export const uiSdkCatalog: Catalog<any, any> = basicCatalog

/**
 * 声明成"由 agent 执行"的函数。
 *
 * 渲染器只带它的签名（用于校验与 catalog 文档），本地没有实现，
 * 因此调用会以 `callAgentFunction` 发给 agent —— 这是 A2UI 1.0 双向 RPC 的入口。
 * 不给 `schema` 时接受任意对象参数。
 */
export interface A2uiAgentFunctionDeclaration {
  name: string
  /** 参数的 JSON Schema。省略时不做参数校验。 */
  schema?: Record<string, unknown>
  /** 返回值类型标识，如 `"string"` / `"void"`；默认 `"any"`。 */
  returnType?: string
  description?: string
  /** 是否必须由用户手势触发（如打开外链）。 */
  requiresUserActivation?: boolean
}

export interface CreateUiSdkCatalogOptions {
  /** 追加或同名覆写渲染器函数；不传时直接用 basic catalog。 */
  functions?: readonly FunctionImplementation[]
  /** 声明由 agent 执行的函数；渲染器本地不实现，调用直接发给 agent。 */
  agentFunctions?: readonly A2uiAgentFunctionDeclaration[]
}

/** 渲染器侧永远不该执行的桩：真跑到这里说明配置错了。 */
function rendererStub(name: string) {
  return () => {
    throw new Error(`Agent function '${name}' must run on the agent, not in the renderer.`)
  }
}

/**
 * 派生一个带自定义函数 / agent 函数的 catalog。
 *
 * `Catalog.copyWith` 会替换整份函数表，所以这里先把内置函数带上；
 * 同名函数按传入顺序覆写，便于宿主用 `Intl` 之外的实现替换 `formatDate`。
 */
export function createUiSdkCatalog(options: CreateUiSdkCatalogOptions = {}): Catalog<any, any> {
  const extra = options.functions ?? []
  const agentFunctions = (options.agentFunctions ?? []).map(
    (declaration) =>
      new AgentFunction({
        name: declaration.name,
        schema: declaration.schema,
        returnType: declaration.returnType,
        description: declaration.description,
        requiresUserActivation: declaration.requiresUserActivation,
        handler: rendererStub(declaration.name),
      }),
  )
  if (extra.length === 0 && agentFunctions.length === 0) return basicCatalog

  const functions = [...basicCatalog.functions.values()]
  for (const fn of extra) {
    const index = functions.findIndex((item) => item.name === fn.name)
    if (index >= 0) functions[index] = fn
    else functions.push(fn)
  }
  return basicCatalog.copyWith({
    functions,
    ...(agentFunctions.length === 0 ? {} : { agentFunctions }),
  })
}

/**
 * 可直接写盘 / 放进 prompt 的 catalog 文档。
 *
 * 用函数而不是常量：文档约 40 KB，只在 agent 侧需要，
 * 渲染器 import 本包时不该为它付一次序列化成本。
 *
 * 需要**文件**而不是对象时，走包的子路径导出：`@ui-sdk-a2ui/core/catalog.json`。
 * 这里不给「文件 URL 常量」：发布成 dist 后，本模块可能被放进共享 chunk 或入口 chunk，
 * `import.meta.url` 的相对位置会随之变化，bundler 还会重写它——两种环境都不可靠。
 */
export function uiSdkCatalogJson(): Record<string, unknown> {
  return basicCatalog.toJson()
}
