import { basicCatalog } from "./adapter"
import type { FunctionImplementation } from "./adapter"

/**
 * basic catalog 的 14 个函数（含 `@index`）的实现。
 *
 * 求值本身由 web_core 的 binder / catalog invoker 完成，本包不重新实现一遍：
 * `formatCurrency`、`formatDate`（TR35 pattern）等的边界条件比看起来多，
 * 抄一份只会和协议产生漂移。这里只把它们暴露出来，便于宿主内省与覆写。
 */
export const builtinFunctions: ReadonlyMap<string, FunctionImplementation> =
  basicCatalog.rendererFunctions as ReadonlyMap<string, FunctionImplementation>

export const builtinFunctionNames: readonly string[] = [...builtinFunctions.keys()]

export function hasBuiltinFunction(name: string): boolean {
  return builtinFunctions.has(name)
}

/** 校验类函数，宿主常用它们判断某个属性是否参与 `@checks`。 */
export const validationFunctionNames = [
  "required",
  "regex",
  "length",
  "numeric",
  "email",
  "and",
  "or",
  "not",
] as const

/** 格式化类函数。 */
export const formattingFunctionNames = [
  "formatString",
  "formatNumber",
  "formatCurrency",
  "formatDate",
  "pluralize",
] as const
