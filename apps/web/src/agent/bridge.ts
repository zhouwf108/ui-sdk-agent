import { attachBridge } from "@ui-sdk-agent/driver/bridge"
import type { BridgeClient, LocalDriver } from "@ui-sdk-agent/driver"

/**
 * 开不开桥是部署决定，不看 dev / 生产：`VITE_AGENT_BRIDGE_URL` 不设就连默认地址，
 * 设成 "off" 就关闭。安全边界在服务端（只绑回环、校验 Origin、可选 token）。
 */
let client: BridgeClient | null = null
let announce = () => {}

export function connectPageBridge(driver: LocalDriver): void {
  const configured = (import.meta.env.VITE_AGENT_BRIDGE_URL as string | undefined)?.trim()
  const url = configured || "ws://127.0.0.1:5174/__agent"

  // attachBridge 默认 3s 重试，只有 dispose 才会停；重复调用（如 HMR）别留旧客户端在后台重连。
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

/** 换路由后把新地址报给桥；连上之前是空操作。 */
export function announcePage(): void {
  announce()
}
