/**
 * 宿主自建的两个业务组件，schema 只写这一份。
 *
 * 三处都用它，任何一处改不动就会立刻暴露：
 * - 渲染器：`defineA2uiComponent({ schema })` → 注册表 → `catalogFromRegistry()`；
 * - agent：能力声明里的 `inlineCatalogs`（文档由上面那份 catalog `toJson()` 生成）；
 * - 服务端测试：`defineCatalog()` 出同一份 catalog，验证脚本模型产的 payload 真的能被接受。
 *
 * 用 `.mjs` 而不是 `.ts`：服务端是纯 Node（不经过任何编译），前端是 Vite。
 * 一份纯数据能被两边直接 import，比各自维护一份 schema 更不容易漂。
 */
export const CHAT_CATALOG_ID = "https://ui-sdk.example/catalogs/chat.json"

export const chatCatalogSpec = {
  id: CHAT_CATALOG_ID,
  title: "对话业务组件",
  description: "宿主在 basic catalog 之外自建的展示型组件，用于对话里的数据概览与快捷选项。",
  instructions:
    "这个 catalog 下只有 StatGrid 与 OptionChips 两个组件，没有容器：一张 surface 就是其中一个组件。" +
    "它们都是叶子组件，不能互相嵌套，也不能放 basic catalog 的组件——要组合请在 basic catalog 的 surface 里做。" +
    "StatGrid 的 items 最多 4 条；OptionChips 只在让用户从少量选项里选一个时使用。",
  components: [
    {
      name: "StatGrid",
      description: "指标卡网格：一组带标签、数值与涨跌的指标，用于概览类回答。",
      properties: {
        title: { type: "string", description: "网格上方的标题，可省略。" },
        columns: { type: "number", description: "每行几个指标，1~4，默认 3。" },
        items: {
          type: "array",
          description: "指标列表，最多 4 条。",
          items: {
            type: "object",
            properties: {
              label: { type: "string", description: "指标名，如「本月销售额」。" },
              value: {
                $ref: "common_types.json#/$defs/DynamicString",
                description: '指标值，已格式化好的文本，可以是 {"@path": ...} 绑定。',
              },
              delta: { type: "string", description: "涨跌描述，如「+12.4%」，可省略。" },
              tone: {
                type: "string",
                enum: ["up", "down", "flat"],
                description: "涨跌方向，决定颜色；省略按 flat 处理。",
              },
            },
            required: ["label", "value"],
            additionalProperties: false,
          },
        },
      },
      required: ["items"],
      unevaluatedProperties: false,
    },
    {
      name: "OptionChips",
      description: "快捷选项：一排可点的标签，点击后把选中的 value 写回数据模型，并可同时派发一个 action。",
      properties: {
        label: { type: "string", description: "选项组上方的说明。" },
        value: {
          $ref: "common_types.json#/$defs/DynamicString",
          description: '当前选中值。只有写成 {"@path": ...} 才能写回。',
        },
        options: {
          type: "array",
          description: "候选项。",
          items: {
            type: "object",
            properties: {
              label: { type: "string", description: "展示文本。" },
              value: { type: "string", description: "稳定值。" },
            },
            required: ["label", "value"],
            additionalProperties: false,
          },
        },
        action: {
          $ref: "common_types.json#/$defs/Action",
          description: "点击后派发的动作，可省略。",
        },
      },
      required: ["options"],
      unevaluatedProperties: false,
    },
  ],
}
