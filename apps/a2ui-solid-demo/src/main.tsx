import { render } from "@solidjs/web"
import { App } from "./App"
import { a2ui, seedDemo } from "./a2ui"
import "./style.css"

/**
 * @ui-sdk/solid 0.1.0-beta.24 在 Solid 2 的开发构建下会大量误报
 * `RUN_WITH_ANCESTOR_OWNER`：它内部的 use-primitive 用 `runWithOwner(owner, …)`
 * 建计算，而 Solid 2 把这种「在祖先 owner 下创建」视为 hydration id 风险。
 * 直接渲染 `<Field><Input/></Field>` 就能复现，与 A2UI 适配层无关；
 * beta.25 已改成先 `createRoot(() => getOwner())` 再写入。
 *
 * 在升级上游之前，demo 只过滤这一条已知误报，其他诊断（STRICT_READ_UNTRACKED 等）照常输出。
 */
const warn = console.warn.bind(console)
console.warn = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].includes("[RUN_WITH_ANCESTOR_OWNER]")) return
  warn(...args)
}

seedDemo()

const { Provider } = a2ui

render(
  () => (
    <Provider>
      <App />
    </Provider>
  ),
  document.getElementById("root")!,
)
