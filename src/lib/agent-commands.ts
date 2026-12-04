import type { Role } from "@/data/users"

/** 面板里展示的用法，`帮助` 命令直接把它显示在结果区。 */
export const COMMAND_HELP: readonly string[] = [
  "帮助 / help / ?：显示用法",
  "筛 <角色> / 筛选 <角色> / 只看 <角色> / 过滤 <角色>：按角色筛选用户",
  "角色写名称或标识（如 管理员 / admin），或用 全部 清空",
  "全部 / 重置 / 重置筛选：清空筛选",
  "定位 <行> <列> / 焦点 / 跳转：移动表格焦点，行列从 1 起算",
  "加人 <姓名> <邮箱> [角色] / 新增用户 <姓名> <邮箱> [角色]：新增用户，角色默认只读",
]

/** 一条命令的解析结果；面板按 kind 决定调用桥的哪几步，解析本身没有副作用。 */
export type ParsedCommand =
  | { kind: "filter"; role: Role | "all" }
  | { kind: "focus"; row: number; col: number }
  | { kind: "add"; name: string; email: string; role: Role }
  | { kind: "help" }
  | { kind: "invalid"; message: string }
  | { kind: "unknown"; input: string }

export type RoleOption = { value: string; label: string }

/** 默认认识种子角色；面板会传入 store 里的最新角色（可能已经增删过）。 */
const DEFAULT_ROLES: RoleOption[] = [
  { value: "admin", label: "管理员" },
  { value: "editor", label: "编辑" },
  { value: "viewer", label: "只读" },
]

// 前缀长的排前面，否则「新增用户 张三 …」会被「新增」抢先吃掉
const filterVerbs = ["筛选", "只看", "过滤", "筛"]
const focusVerbs = ["定位", "焦点", "跳转"]
const addVerbs = ["新增用户", "加人", "新增"]

const filterUsage = "用法：筛 <角色>，角色写名称或标识，或用 全部 清空。"
const focusUsage = "用法：定位 <行> <列>，行列从 1 起算，例如 定位 2 3。"
const addUsage = "用法：加人 <姓名> <邮箱> [角色]，角色写名称或标识。"

function tokensOf(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean)
}

/** 命中任一动词开头时返回去掉动词的剩余文本，没命中返回 undefined。 */
function afterVerb(text: string, verbs: string[]): string | undefined {
  for (const verb of verbs) {
    if (text.startsWith(verb)) return text.slice(verb.length).trim()
  }
  return undefined
}

/** 名称和标识都算：角色可以叫「审计员」，标识是 auditor。 */
function resolveRole(token: string, options: RoleOption[]): Role | "all" | undefined {
  const needle = token.trim().toLowerCase()
  if (needle === "全部" || needle === "全部角色" || needle === "all") return "all"
  const hit = options.find(
    (option) => option.value.toLowerCase() === needle || option.label.toLowerCase() === needle,
  )
  return hit?.value
}

function looksLikeEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}

function parseFilter(rest: string, options: RoleOption[]): ParsedCommand {
  const [token] = tokensOf(rest)
  if (!token) return { kind: "invalid", message: filterUsage }

  const role = resolveRole(token, options)
  if (!role) return { kind: "invalid", message: `未知角色：${token}。${filterUsage}` }
  return { kind: "filter", role }
}

function parseFocus(rest: string): ParsedCommand {
  const parts = tokensOf(rest)
  const row = Number(parts[0])
  const col = Number(parts[1])
  const usable = parts.length >= 2 && Number.isInteger(row) && Number.isInteger(col)
  if (!usable || row < 1 || col < 1) return { kind: "invalid", message: focusUsage }
  // 人从 1 数起，网格是 0 基
  return { kind: "focus", row: row - 1, col: col - 1 }
}

function parseAdd(rest: string, options: RoleOption[]): ParsedCommand {
  const parts = tokensOf(rest)
  if (parts.length < 2) return { kind: "invalid", message: addUsage }

  const [name, email, roleToken] = parts
  if (!looksLikeEmail(email)) {
    return { kind: "invalid", message: `邮箱格式不正确：${email}。${addUsage}` }
  }

  if (roleToken === undefined) return { kind: "add", name, email, role: "viewer" }

  const role = resolveRole(roleToken, options)
  if (!role || role === "all") {
    return { kind: "invalid", message: `未知角色：${roleToken}。${addUsage}` }
  }
  return { kind: "add", name, email, role }
}

/**
 * 把一条中文命令解析成结构化指令：大小写与多余空白都不敏感，中英文别名等价。
 * 认识不了的输入不抛错，用 invalid / unknown 交给面板提示。
 */
export function parseCommand(input: string, options: RoleOption[] = DEFAULT_ROLES): ParsedCommand {
  const raw = input.trim()
  const lowered = raw.toLowerCase()

  if (lowered === "") return { kind: "unknown", input: raw }
  if (lowered === "帮助" || lowered === "help" || lowered === "?" || lowered === "？") {
    return { kind: "help" }
  }
  if (lowered === "全部" || lowered === "全部角色" || lowered === "重置" || lowered === "重置筛选") {
    return { kind: "filter", role: "all" }
  }

  const filterRest = afterVerb(raw, filterVerbs)
  if (filterRest !== undefined) return parseFilter(filterRest, options)

  const focusRest = afterVerb(raw, focusVerbs)
  if (focusRest !== undefined) return parseFocus(focusRest)

  const addRest = afterVerb(raw, addVerbs)
  if (addRest !== undefined) return parseAdd(addRest, options)

  return { kind: "unknown", input: raw }
}
