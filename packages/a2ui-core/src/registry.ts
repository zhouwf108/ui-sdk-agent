import type { A2uiComponentDefinition } from "./types"

/**
 * 声明一个 catalog 组件。
 *
 * core 不认识框架类型，因此 `component` 保持 `unknown`；
 * `a2ui-vue` 在注册表里把它当 Vue 组件用。将来的 `a2ui-react` 复用同一份签名。
 */
export function defineA2uiComponent<T extends A2uiComponentDefinition>(definition: T): T {
  if (!definition.name) throw new TypeError("defineA2uiComponent: name is required")
  if (!definition.component) throw new TypeError(`defineA2uiComponent(${definition.name}): component is required`)
  return definition
}

/**
 * 组件名 → 实现。
 *
 * A2UI 的组件名是 payload 里唯一的白名单依据：注册表里没有的名字一律不渲染，
 * 即使 payload 合法（自定义 catalog 尚未注册时就是这种情况）。
 */
export class ComponentRegistry {
  private readonly entries = new Map<string, A2uiComponentDefinition>()

  constructor(definitions: Iterable<A2uiComponentDefinition> = []) {
    for (const definition of definitions) this.register(definition)
  }

  register(definition: A2uiComponentDefinition): this {
    this.entries.set(definition.name, definition)
    return this
  }

  registerAll(definitions: Iterable<A2uiComponentDefinition>): this {
    for (const definition of definitions) this.register(definition)
    return this
  }

  unregister(name: string): boolean {
    return this.entries.delete(name)
  }

  get(name: string): A2uiComponentDefinition | undefined {
    return this.entries.get(name)
  }
  has(name: string): boolean {
    return this.entries.has(name)
  }

  get names(): string[] {
    return [...this.entries.keys()]
  }

  get size(): number {
    return this.entries.size
  }

  /** 派生一个独立的注册表，原注册表不变。 */
  extend(definitions: Iterable<A2uiComponentDefinition>): ComponentRegistry {
    return new ComponentRegistry([...this.entries.values(), ...definitions])
  }
}
