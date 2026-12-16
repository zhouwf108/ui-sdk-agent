/**
 * agent 侧拿到"这份界面支持什么"之后，把 catalog 定下来。
 *
 * 三条来自 A2UI 1.0 的事实，代码里都体现出来了：
 * 1. agent 自己只注册一份 baseline（这里是 basic catalog 的派生：18 组件 + 15 函数，
 *    多出来那个是只在 agent 侧实现的 `queryBudget`）；
 * 2. 渲染器声明里的 `inlineCatalogs` 是**完整文档**，远端 agent 没有本地文件也能认识宿主的自建组件；
 * 3. `supportedCatalogIds` 决定哪些基线 catalog 生效 —— 渲染器没说要用 basic，它就不该被激活。
 */
import { CatalogConfig, readRendererCapabilities, resolveCatalogs } from "@a2ui/agent"
import { UI_SDK_CATALOG_ID, createUiSdkCatalog } from "@ui-sdk-a2ui/core"
import { AGENT_FUNCTION_DECLARATIONS } from "../shared/agent-functions.mjs"

export const PROTOCOL_VERSION = "1.0"

let baseline
/**
 * basic catalog 的 agent 侧副本：只用来做 prompt 和校验，不需要函数实现。
 *
 * 关键细节：它和渲染器那份是**同一份派生结果** —— 渲染器用
 * `createUiSdkCatalog({ agentFunctions })` 加了 `queryBudget`，但派生 catalog 沿用 basic 的 id，
 * agent 侧激活自己那份时不会收到任何差异。少一个声明，模型输出里绑了这个函数的整块就会被
 * `Unrecognized function` 拒掉（本地能复现：差旅报销场景）。
 */
function baselineConfig() {
  baseline ??= new CatalogConfig(createUiSdkCatalog({ agentFunctions: AGENT_FUNCTION_DECLARATIONS }))
  return baseline
}

/**
 * @param {unknown} capabilities 渲染器发来的 `a2uiRendererCapabilities["1.0"]`
 * @returns {{ catalogs: import("@a2ui/agent").CatalogApi[], declared: Record<string, unknown> | undefined }}
 */
export function negotiateCatalogs(capabilities) {
  const declared = readRendererCapabilities({ a2uiRendererCapabilities: capabilities }, PROTOCOL_VERSION)
  const catalogs = resolveCatalogs([baselineConfig()], declared, true)
  return { catalogs, declared }
}

/** 给日志和调试面板用的摘要。 */
export function summarizeCatalogs(catalogs) {
  return catalogs.map((catalog) => {
    const names = [...catalog.components.keys()]
    return {
      id: catalog.id,
      builtin: catalog.id === UI_SDK_CATALOG_ID,
      components: names.length,
      names,
      functions: [...catalog.functions.keys()],
    }
  })
}
