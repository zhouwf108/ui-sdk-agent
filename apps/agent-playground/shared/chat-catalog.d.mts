/** 与 `chat-catalog.mjs` 一一对应的类型声明：前端只读这几个字段，不在这里做 schema 推导。 */

export interface ChatCatalogComponentSpec {
  name: string
  description?: string
  properties: Record<string, unknown>
  required?: readonly string[]
  unevaluatedProperties?: boolean
}

export interface ChatCatalogSpec {
  id: string
  title: string
  description: string
  instructions: string
  components: readonly ChatCatalogComponentSpec[]
}

export declare const CHAT_CATALOG_ID: string
export declare const chatCatalogSpec: ChatCatalogSpec
