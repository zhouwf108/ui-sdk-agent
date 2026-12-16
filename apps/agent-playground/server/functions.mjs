/**
 * agent 侧真正"有实现"的函数。
 *
 * 渲染器只声明签名（`createUiSdkCatalog({ agentFunctions })` 里那份），本地没有实现，
 * 所以点按钮时会发 `callAgentFunction` 出来，这里回 `agentFunctionResponse` 结掉挂起调用。
 * 这是 A2UI 1.0 双向 RPC 里"界面能触发业务逻辑"的那一半。
 *
 * 数据是确定性的假数据：同一个城市永远同样的数字，方便截图和对比。
 */

function hash(text) {
  let value = 0
  for (const char of String(text)) value = (value * 31 + char.codePointAt(0)) % 1_000_003
  return value
}

export const AGENT_FUNCTIONS = {
  /** 部门差旅预算。 */
  queryBudget(args = {}) {
    const city = String(args.city ?? "").trim() || "未指定"
    const seed = hash(city)
    const total = 50_000 + (seed % 10) * 5_000
    const used = Math.round(total * (0.42 + (seed % 40) / 100))
    return {
      city,
      currency: "CNY",
      total,
      used,
      available: total - used,
      updatedAt: "2026-12-16",
    }
  },

  /** 按客户号查档案。 */
  lookupCustomer(args = {}) {
    const id = String(args.id ?? "").trim().toUpperCase() || "C-0000"
    const seed = hash(id)
    const tiers = ["普通", "银卡", "金卡", "黑卡"]
    return {
      id,
      name: `客户 ${id.slice(-4)}`,
      tier: tiers[seed % tiers.length],
      since: `${2016 + (seed % 9)}-0${1 + (seed % 9)}`,
      owner: `客户经理 ${String.fromCodePoint(0x4e00 + (seed % 500))}`,
    }
  },
}

/**
 * 执行一次 `callAgentFunction`。
 *
 * 入参是**协议原文**的那个信封体：`{ surfaceId, functionCallId, callFunction: { "@call", args } }`
 * —— 渲染器的出站消息在包里已经被归一成 `{ name, args }`，宿主用 `toWireMessage()` 还原，
 * 于是 agent 侧拿到的和 A2UI 1.0 定义的完全一致，换成远端 agent 时不用改这里。
 *
 * @param {Record<string, unknown>} body `message.callAgentFunction`
 * @returns {{ value?: unknown, error?: { code: string, message: string } }}
 */
export function runAgentFunction(body) {
  const callFunction = body?.callFunction && typeof body.callFunction === "object" ? body.callFunction : {}
  const name = typeof callFunction["@call"] === "string" ? callFunction["@call"] : ""
  const implementation = AGENT_FUNCTIONS[name]
  if (!implementation) {
    return { error: { code: "UNKNOWN_FUNCTION", message: `agent 侧没有实现函数 ${name || "(空)"}` } }
  }
  const args = callFunction.args && typeof callFunction.args === "object" ? callFunction.args : {}
  try {
    return { value: implementation(args) }
  } catch (error) {
    return { error: { code: "FUNCTION_FAILED", message: error instanceof Error ? error.message : String(error) } }
  }
}
