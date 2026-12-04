import { mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { userGrid } from "./user-grid"

const markup = `
  <root>
    <row>
      <cell id="0:0" row="0" col="0">A1</cell>
      <cell id="0:1" row="0" col="1">B1</cell>
    </row>
    <row>
      <cell id="1:0" row="1" col="0">A2</cell>
      <cell id="1:1" row="1" col="1">B2</cell>
    </row>
  </root>
`

test("gives the grid one tab stop", () => {
  const view = mount(userGrid, { rowCount: 2, colCount: 2 }, markup)
  try {
    const cells = [...document.querySelectorAll('[data-slot="user-grid-cell"]')]
    expect(cells).toHaveLength(4)
    expect(cells.filter((cell) => cell.getAttribute("tabindex") === "0")).toHaveLength(1)
    expect(cells[0].getAttribute("tabindex")).toBe("0")
  } finally {
    view.unmount()
  }
})

test("moves the active cell with arrows, Home and End", async () => {
  const view = mount(userGrid, { rowCount: 2, colCount: 2 }, markup)
  try {
    const cells = [...document.querySelectorAll('[data-slot="user-grid-cell"]')]
    await view.keys("Tab")
    expect(document.activeElement).toBe(cells[0])
    await view.keys("ArrowRight")
    expect(document.activeElement).toBe(cells[1])
    await view.keys("ArrowDown")
    expect(document.activeElement).toBe(cells[3])
    await view.keys("Home")
    expect(document.activeElement).toBe(cells[2])
    await view.keys("End")
    expect(document.activeElement).toBe(cells[3])
  } finally {
    view.unmount()
  }
})

test("marks the active cell and moves the tab stop with it", async () => {
  const view = mount(userGrid, { rowCount: 2, colCount: 2 }, markup)
  try {
    const cells = [...document.querySelectorAll('[data-slot="user-grid-cell"]')]
    await view.keys("Tab", "ArrowRight")
    expect(cells[1].hasAttribute("data-active")).toBe(true)
    expect(cells[0].hasAttribute("data-active")).toBe(false)
    expect(cells[1].getAttribute("tabindex")).toBe("0")
    expect(cells[0].getAttribute("tabindex")).toBe("-1")
  } finally {
    view.unmount()
  }
})
