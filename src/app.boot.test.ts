import { render } from "@testing-library/vue"
import { expect, test } from "vitest"
import App from "@/App.vue"
import { router } from "@/router"

test("app boots on /roles", async () => {
  await router.push("/roles")
  await router.isReady()
  render(App, { global: { plugins: [router] } })
  expect(document.body.textContent).toContain("角色管理")
})
