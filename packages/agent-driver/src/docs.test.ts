import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_INSTRUCTIONS, DEFAULT_TOOLS } from "./mcp"

/**
 * 文档是契约的一部分：导出了新入口、加了新工具或新错误码却忘了改 docs，调用方的 agent 就会走空。
 * 这里只校验「名字对得上」，不校验语义——措辞靠 review。
 */
const root = join(dirname(dirname(decodeURIComponent(import.meta.url.replace(/^file:\/\/\//, "")))))
const read = (relative: string): string => readFileSync(join(root, relative), "utf8")

const pkg = JSON.parse(read("package.json")) as {
  exports: Record<string, unknown>
  files: string[]
}
const llms = read("docs/llms.txt")
const agents = read("docs/agents.md")
const protocol = read("docs/protocol.md")
const types = read("src/types.ts")

const specifier = (key: string): string =>
  key === "." ? "@ui-sdk-agent/driver" : `@ui-sdk-agent/driver/${key.slice(2)}`

describe("agent-facing docs", () => {
  it("lists every exported entry point in llms.txt", () => {
    const keys = Object.keys(pkg.exports)
    expect(keys.length).toBeGreaterThan(0)
    for (const key of keys) {
      expect(llms, `${specifier(key)} 未出现在 docs/llms.txt`).toContain(`\`${specifier(key)}\``)
    }
  })

  it("ships both agent-facing docs", () => {
    expect(pkg.files).toContain("docs/llms.txt")
    expect(pkg.files).toContain("docs/agents.md")
    expect(llms).toContain("agents.md")
    expect(agents).toContain("llms.txt")
  })

  it("ships the changelog", () => {
    // 不在 files 里就会发一个查不到变更记录的版本 —— 这个包之前一直没有 CHANGELOG.md。
    expect(pkg.files).toContain("CHANGELOG.md")
  })

  it("keeps the prompt block in agents.md identical to the MCP instructions", () => {
    const text = agents.replace(/\r\n/g, "\n")
    const start = text.indexOf("```text\n操作本页面")
    expect(start, "docs/agents.md 里没有那段给模型的提示").toBeGreaterThan(-1)
    const end = text.indexOf("\n```", start)
    expect(text.slice(start + "```text\n".length, end)).toBe(DEFAULT_INSTRUCTIONS)
  })

  it("keeps the error codes in sync with the protocol", () => {
    const start = types.indexOf("export type DriverErrorCode")
    expect(start).toBeGreaterThan(-1)
    const codes = [...types.slice(start, start + 300).matchAll(/"([a-z-]+)"/g)].map((m) => m[1] ?? "")
    expect(codes).toHaveLength(7)
    for (const code of codes) {
      expect(protocol, `${code} 未出现在 docs/protocol.md`).toContain(code)
      expect(llms, `${code} 未出现在 docs/llms.txt`).toContain(code)
    }
  })

  it("lists every default MCP tool", () => {
    for (const tool of DEFAULT_TOOLS) {
      expect(llms, `${tool.name} 未出现在 docs/llms.txt`).toContain(tool.name)
      expect(protocol, `${tool.name} 未出现在 docs/protocol.md`).toContain(tool.name)
    }
  })
})
