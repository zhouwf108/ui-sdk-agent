/**
 * agent 侧函数的声明：只有签名，没有实现。
 *
 * 为什么要有这个共享文件：这类函数属于"渲染器认识、但只有 agent 能算"的一类
 * （`createUiSdkCatalog({ agentFunctions })` 派生的 catalog 里，它们是带桩的 `AgentFunction`）。
 * 派生出来的 catalog **沿用 basic 的 id**，所以 agent 侧看到 `supportedCatalogIds` 里的 basic
 * 会去激活它自己那份 —— 如果那一份没有这些声明，校验器就会以
 * `Unrecognized function 'queryBudget'` 拒掉整块，界面上什么都不会出现。
 *
 * 两个消费方，必须是同一份：
 * - 渲染器：`createUiSdkCatalog({ agentFunctions: AGENT_FUNCTION_DECLARATIONS })`；
 * - agent：`server/catalogs.mjs` 用它建 baseline，于是同样的声明也进了 prompt，
 *   模型才知道"有这么个函数可以绑到按钮上"。
 *
 * 用 `.mjs` 的原因和 `chat-catalog.mjs` 一样：服务端是纯 Node，前端走 Vite，一份纯数据两边直接 import。
 */
export const AGENT_FUNCTION_DECLARATIONS = [
  {
    name: "queryBudget",
    description: "查询某个城市的部门差旅预算余额。",
    returnType: "object",
    schema: {
      type: "object",
      properties: {
        city: {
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
      required: ["city"],
      additionalProperties: false,
    },
  },
]
