import { fireEvent, render, screen } from "@testing-library/vue"
import { Toast, ToastRegion, ToastTitle, toast } from "@ui-sdk/vue/toast"
import { defineComponent, h } from "vue"
import { expect, test } from "vitest"

/**
 * `ModeDemos` 里的 Toast 类型按钮走的是 `toast.success / info / warning / error`。
 * 这里只验证这条链路：调用后通知进队列，并且类型落在 data-type 上（皮肤靠它上色）。
 */
const Types = defineComponent({
  setup() {
    return () =>
      h("div", [
        h("button", { type: "button", onClick: () => toast.success("已保存") }, "成功"),
        h("button", { type: "button", onClick: () => toast.error("保存失败") }, "错误"),
        h(ToastRegion, null, {
          default: () => h(Toast, null, { default: () => h(ToastTitle) }),
        }),
      ])
  },
})

test("toast.success and toast.error reach the region with their type", async () => {
  render(Types)

  await fireEvent.click(screen.getByText("成功"))
  const saved = await screen.findByText("已保存")
  expect(saved.closest("[data-type]")?.getAttribute("data-type")).toBe("success")

  await fireEvent.click(screen.getByText("错误"))
  const failed = await screen.findByText("保存失败")
  expect(failed.closest("[data-type]")?.getAttribute("data-type")).toBe("error")
})
