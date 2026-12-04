import { fireEvent, render, screen, waitFor } from "@testing-library/vue"
import { createAgent } from "@ui-sdk/vue/agent"
import { expect, test } from "vitest"
import { createMemoryHistory, createRouter } from "vue-router"
import AppNav from "./AppNav.vue"
import { routes } from "@/router"

function makeRouter(initial: string) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  router.push(initial)
  return router
}

test("导航项指向真实路由，且只有当前页带 aria-current", async () => {
  const router = makeRouter("/users")
  await router.isReady()

  render(AppNav, { global: { plugins: [router] } })

  const users = screen.getByRole("button", { name: "用户管理" })
  const roles = screen.getByRole("button", { name: "角色管理" })

  expect(users.getAttribute("aria-current")).toBe("page")
  expect(roles.getAttribute("aria-current")).toBeNull()

  await fireEvent.click(roles)

  await waitFor(() => expect(router.currentRoute.value.path).toBe("/roles"))
  await waitFor(() => expect(roles.getAttribute("aria-current")).toBe("page"))
  expect(users.getAttribute("aria-current")).toBeNull()
})

test("agent 能在快照里看到导航，并按它换页", async () => {
  const router = makeRouter("/users")
  await router.isReady()

  render(AppNav, { global: { plugins: [router] } })

  const agent = createAgent({ allow: () => true })
  const labels = agent.snapshot().map((entry) => entry.label)
  expect(labels).toContain("用户管理")
  expect(labels).toContain("角色管理")

  const pressed = await agent.act({ steps: [{ ref: "角色管理", action: "press" }] })
  expect(pressed.ok, pressed.error?.message).toBe(true)
  await waitFor(() => expect(router.currentRoute.value.path).toBe("/roles"))
})

test("未知地址回落到用户管理", async () => {
  const router = makeRouter("/没有这个页面")

  await waitFor(() => expect(router.currentRoute.value.path).toBe("/users"))
})
