import { attachBridge } from "@ui-sdk-agent/driver/bridge"
import type { BridgeClient, LocalDriver } from "@ui-sdk-agent/driver"

/**
 * 页面桥：连本机的 ui-sdk 桥服务（默认 ws://127.0.0.1:5174/__agent），
 * 让 MCP server、脚本、其他本机工具能间接操作这个页面。
 *
 * 不按 dev / 生产区分——要不要开是一条部署决定，用 VITE_AGENT_BRIDGE_URL 控制：
 * 不设就连默认地址，设成 "off" 就完全关闭。服务端才是安全边界（只绑回环、
 * 校验 Origin、可选 token），页面这侧只负责连。
 *
 * 放在 `src/agent/` 里的原因和其它适配器一样：所有「包 ↔ 应用」的接线集中一处，
 * 页面组件和路由只看见 `announcePage()` 这样的应用语义。
 */
let client: BridgeClient | null = null
let announce = () => {}

export function connectPageBridge(driver: LocalDriver): void {
  const configured = (import.meta.env.VITE_AGENT_BRIDGE_URL as string | undefined)?.trim()
  const url = configured || "ws://127.0.0.1:5174/__agent"

  // 重复调用（HMR、或将来在组件里调用）不能让旧客户端在后台一直重连：
  // attachBridge 默认 3s 重试，只有 dispose 才会停。
  client?.dispose()
  client = null
  announce = () => {}

  if (url === "off") {
    return
  }

  const token = (import.meta.env.VITE_AGENT_BRIDGE_TOKEN as string | undefined)?.trim()
  const next = attachBridge(driver, {
    url,
    ...(token ? { token } : {}),
    announce: () => ({ url: location.href, title: document.title }),
  })
  client = next
  announce = () => next.announce()
}

/**
 * 换路由后把新地址报给桥；连上之前是空操作。
 *
 * 由 `main.ts` 注册在 router 的 afterEach 之后，所以跑的时候 document.title
 * 已经是新页面的标题。
 */
export function announcePage(): void {
  announce()
}
