import { ResolvedBinding, isComponentNode, isWritable } from "./adapter"
import type { A2uiPropValue, A2uiProps, ResolvedNodeProps } from "./types"

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * 递归解包 `ResolvedBinding`。
 *
 * 节点自己的属性是一层；`accessibility`、`tabs[]` 这类嵌套对象里仍然可能是绑定
 * （例如 `accessibility.label`），所以按对象与数组继续走一层。
 * `ComponentNode` 与函数原样保留：前者交给 `ComponentHost`，后者是动作闭包。
 */
export function unwrapValue(value: unknown): A2uiPropValue {
  if (value instanceof ResolvedBinding) return unwrapValue(value.value)
  if (Array.isArray(value)) return value.map(unwrapValue)
  if (isComponentNode(value)) return value
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [key, inner] of Object.entries(value)) out[key] = unwrapValue(inner)
    return out
  }
  return value
}

/**
 * 把一个节点的属性快照拆成「值」与「写回函数」。
 *
 * 写回只发生在顶层动态属性上（与 binder 的 `set<Prop>` 一致）；
 * 字面量属性拿不到 setter —— 让它"看起来可写但静默丢弃"比直接没有更危险。
 */
export function readNodeProps(props: Record<string, unknown> | undefined): ResolvedNodeProps {
  const values: A2uiProps = {}
  const setters: Record<string, (value: A2uiPropValue) => void> = {}
  if (!props) return { values, setters }

  for (const [key, inner] of Object.entries(props)) {
    values[key] = unwrapValue(inner)
    if (inner instanceof ResolvedBinding && isWritable(inner)) {
      setters[key] = (value: A2uiPropValue) => inner.set(value as never)
    }
  }
  return { values, setters }
}

/** 属性是否可写回 dataModel。 */
export function hasSetter(props: ResolvedNodeProps, key: string): boolean {
  return typeof props.setters[key] === "function"
}

/** 取字符串属性，`null` / `undefined` / 非字符串一律给空串。 */
export function stringProp(values: A2uiProps, key: string, fallback = ""): string {
  const value = values[key]
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return fallback
}

/** 取数字属性，缺省或非数字给 `fallback`。 */
export function numberProp(values: A2uiProps, key: string, fallback: number): number {
  const value = values[key]
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

/** 取枚举属性；不在白名单里返回 `fallback`。 */
export function enumProp<T extends string>(values: A2uiProps, key: string, allowed: readonly T[], fallback: T): T {
  const value = values[key]
  return allowed.includes(value as T) ? (value as T) : fallback
}
