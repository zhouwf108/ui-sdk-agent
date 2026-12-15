import { createUiSdkCatalog } from "@ui-sdk-a2ui/angular"

/**
 * demo 用的 catalog：在 basic catalog 上多声明一个「由 agent 执行」的函数。
 *
 * `lookupCustomer` 只带签名，渲染器没有实现。A2UI 1.0 的 strict 校验认签名，
 * 所以不声明它，引用它的组件会被整条拒绝；声明之后调用才会被路由到 agent。
 *
 * 参数里的 `id` 允许两种形态：字面量字符串，或 `{"@path": ...}` 数据绑定。
 * 只写 `{"type": "string"}` 的话，`{"@path": "/customerId"}` 会在静态校验阶段
 * 就被判成"不是字符串"——这正是 basic catalog 里 `DynamicString` 存在的理由。
 */
export const demoCatalog = createUiSdkCatalog({
  agentFunctions: [
    {
      name: "lookupCustomer",
      description: "按客户号查询客户档案（demo 里由本地 mock agent 回答）",
      schema: {
        type: "object",
        properties: {
          id: {
            oneOf: [
              { type: "string" },
              {
                type: "object",
                properties: { "@path": { type: "string" } },
                required: ["@path"],
                additionalProperties: false,
              },
            ],
          },
        },
        required: ["id"],
        additionalProperties: false,
      },
      returnType: "object",
    },
  ],
})
