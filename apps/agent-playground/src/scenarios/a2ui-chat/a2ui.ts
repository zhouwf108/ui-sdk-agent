/**
 * 渲染器装配：两套 catalog + 两个自建组件。
 *
 * 主 catalog  = 官方 basic catalog 派生而来：18 组件 / 14 函数，另加一个 agent 函数 `queryBudget`
 * 自建 catalog = StatGrid / OptionChips，id 用稳定 URL
 *
 * 为什么不把自建组件塞进 basic 那份：catalog 是**白名单**，一张 surface 的每个组件
 * 都要在它的 catalogId 里。合进去意味着要重建一份"basic + 自建"的 catalog，
 * 而 basic 的 14 个函数是带实现的实例（formatDate 之类），从 JSON 重建会丢实现。
 * 分开两份最省事，也正好演示"一次对话里多个 catalog 并存"。
 */
import {
  ComponentRegistry,
  assertCatalogMatchesRegistry,
  catalogFromRegistry,
  createA2ui,
  createUiSdkCatalog,
  defineA2uiComponent,
} from "@ui-sdk-a2ui/vue"
import { AGENT_FUNCTION_DECLARATIONS } from "../../../shared/agent-functions.mjs"
import { CHAT_CATALOG_ID, chatCatalogSpec } from "../../../shared/chat-catalog.mjs"
import { handleAction, handleError, handleOutbound } from "./chat"
import OptionChips from "./OptionChips.vue"
import StatGrid from "./StatGrid.vue"

/** 从共享 schema 里取某个组件那一段，注册表与 catalog 保证同源。 */
function schemaOf(name: string) {
  const entry = chatCatalogSpec.components.find((component) => component.name === name)
  if (!entry) throw new Error(`shared/chat-catalog.mjs 里没有组件 ${name}`)
  return {
    description: entry.description,
    properties: entry.properties,
    required: entry.required,
    ...(entry.unevaluatedProperties === undefined ? {} : { unevaluatedProperties: entry.unevaluatedProperties }),
  }
}

const statGrid = defineA2uiComponent({ name: "StatGrid", component: StatGrid, schema: schemaOf("StatGrid") })
const optionChips = defineA2uiComponent({ name: "OptionChips", component: OptionChips, schema: schemaOf("OptionChips") })

/** 只装自建组件的注册表：生成的 catalog 里就只有这两个名字。 */
const chatRegistry = new ComponentRegistry([statGrid, optionChips])

export const chatCatalog = catalogFromRegistry(chatRegistry, {
  id: CHAT_CATALOG_ID,
  title: chatCatalogSpec.title,
  description: chatCatalogSpec.description,
  instructions: chatCatalogSpec.instructions,
})

// 启动自检：少一个（agent 生成了渲染不了的组件）或多一个（永远收不到 payload）都会在这里炸。
assertCatalogMatchesRegistry(chatCatalog, chatRegistry)

/**
 * 主 catalog：官方 basic catalog + 一个"只在 agent 侧实现"的函数。
 *
 * `queryBudget` 只有签名，渲染器本地没有实现，所以点按钮时会发 `callAgentFunction` 出去，
 * 由服务端的 `/api/agent-function` 回答 —— 这是 A2UI 双向 RPC 的那一半。
 *
 * 声明放在 `shared/agent-functions.mjs`：派生 catalog 沿用 basic 的 id，agent 侧必须注册
 * 同一份声明，否则严格校验会拒掉整块（见那个文件里的说明）。
 */
const mainCatalog = createUiSdkCatalog({ agentFunctions: AGENT_FUNCTION_DECLARATIONS })

export const a2ui = createA2ui({
  catalogs: [mainCatalog],
  components: [statGrid, optionChips],
  // 流式 agent 的 `updateComponents` 会随模型吐字不断变长：先生成的 `root` 会引用还没
  // 生成的子组件，改结构时也会把旧组件留在原处（协议没有删除单个组件的消息）。
  // 逐条按整树严格校验会把中间那几十帧整帧丢弃，界面要等到最后一条才出现。
  // 打开后中间帧照常应用，收尾时 `chat.ts` 用 `checkTopology()` 复检一次。
  deferTopology: true,
  // 用箭头包一层，而不是直接传引用：`chat.ts` 与这里互相 import（它要用 a2ui 发消息），
  // 包一层就把读取推迟到真正触发时，绕开循环依赖的初始化顺序问题。
  onAction: (action) => handleAction(action),
  onOutbound: (message) => handleOutbound(message as never),
  onError: (issue) => handleError(issue),
})
