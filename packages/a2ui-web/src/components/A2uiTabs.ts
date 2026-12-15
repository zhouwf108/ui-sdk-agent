import type { UiTabsElement } from "@ui-sdk/web/events"
import { applyAttrs, applyStyle, setHidden, uiElement } from "../dom"
import { eventValue } from "../inputs"
import { tabEntriesOf } from "@ui-sdk-a2ui/core"
import type { A2uiTabEntry } from "@ui-sdk-a2ui/core"
import type { A2uiComponentRenderer } from "../types"

/**
 * `tabs[] = { title, child }` → ui-sdk 的 Tabs 组合。
 *
 * 选中项是本地视图状态：协议里 `Tabs` 只有 `tabs[]`，没有 selected 索引，
 * 也不该为此写回 dataModel。默认第一个可见项，与官方 Lit 参考实现一致。
 *
 * 非当前 panel 的子节点会被卸载（只保留空的 `<ui-tabs-panel>`），
 * 与 React 版 `TabsPanel` 的默认 `keepMounted: false` 一致：切到「媒体」页之前，
 * Video / AudioPlayer 根本不会被创建。
 */
export const A2uiTabs: A2uiComponentRenderer = (ctx) => {
  const root = document.createElement("div")
  const tabs = uiElement<UiTabsElement>("ui-tabs")
  const list = document.createElement("ui-tabs-list")
  tabs.append(list)
  root.append(tabs)

  let selected: string | null = null
  let signature = ""
  let entries: A2uiTabEntry[] = []
  let panels = new Map<string, HTMLElement>()

  function show(): void {
    const current = entries.find((entry) => entry.value === selected)?.value ?? entries[0]?.value ?? null
    if (current !== null && tabs.value !== current) tabs.value = current
    for (const entry of entries) {
      const panel = panels.get(entry.value)
      if (!panel) continue
      // 只渲染当前页；其余页清空，避免隐藏的媒体继续加载。
      ctx.renderNode(panel, entry.value === current ? entry.node : undefined, `tab:${entry.value}`)
    }
  }

  tabs.addEventListener("valuechange", (event) => {
    const next = eventValue(event)
    selected = typeof next === "string" ? next : null
    show()
  })

  ctx.watch((view) => {
    const next = tabEntriesOf(view.values.tabs)
    applyAttrs(root, view.dataAttrs)
    applyStyle(root, view.weightStyle)
    applyAttrs(list, view.ariaAttrs)
    setHidden(root, next.length === 0)

    const nextSignature = next.map((entry) => `${entry.value}\u0000${entry.title}`).join("\u0001")
    if (nextSignature !== signature) {
      for (const [value, panel] of panels) ctx.renderNode(panel, undefined, `tab:${value}`)
      signature = nextSignature
      entries = next
      panels = new Map()
      list.replaceChildren()
      const children: Element[] = [list]
      for (const entry of next) {
        const tab = uiElement("ui-tabs-tab", { value: entry.value })
        const button = document.createElement("button")
        button.type = "button"
        button.textContent = entry.title
        tab.append(button)
        list.append(tab)

        const panel = document.createElement("ui-tabs-panel")
        panel.setAttribute("value", entry.value)
        panels.set(entry.value, panel)
        children.push(panel)
      }
      tabs.replaceChildren(...children)
    } else {
      entries = next
    }

    show()
  })

  return root
}
