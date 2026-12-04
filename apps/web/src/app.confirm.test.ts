import { render, screen, waitFor } from "@testing-library/vue"
import { expect, test } from "vitest"
import App from "@/App.vue"
import { agent } from "@/agent"
import { resetStore } from "@/data/store"
import { router } from "@/router"

test("确认框在弹窗里也能出来", async () => {
  resetStore()
  await router.push("/roles")
  await router.isReady()
  render(App, { global: { plugins: [router] } })

  const opened = await agent.act({ steps: [{ ref: "新增角色", action: "press" }] })
  expect(opened.ok, opened.error?.message).toBe(true)

  await agent.act({
    steps: [
      { ref: "角色名称", action: "setValue", args: ["临时"] },
      { ref: "标识", action: "setValue", args: ["temp"] },
    ],
  })

  // 不 await：这一步在等「允许」
  const pending = agent.act({ steps: [{ ref: "创建角色", action: "press" }] })
  await waitFor(() => expect(screen.queryByText("需要你确认")).toBeTruthy(), { timeout: 3000 })

  const allow = screen.getByRole("button", { name: "允许" })
  allow.click()
  const done = await pending
  expect(done.ok, done.error?.message).toBe(true)
})
