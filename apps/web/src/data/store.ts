import { computed, ref } from "vue"
import {
  initialRoles,
  initialUsers,
  type Role,
  type RoleDef,
  type User,
} from "./users"

/**
 * 应用的内存数据层：用户和角色都在这里改，两个页面看到的是同一份。
 *
 * 没接后端，所以刷新即回到种子数据；校验放在写入函数里，界面只负责把
 * 抛出来的中文错误显示出来——这样对话框、agent、面板走的是同一套规则。
 */

export const users = ref<User[]>(initialUsers.map((user) => ({ ...user })))

export const roles = ref<RoleDef[]>(
  initialRoles.map((role) => ({ ...role, grants: [...role.grants] })),
)

/** 给 Select 用的选项：value 是角色标识，label 是名字。 */
export const roleOptions = computed(() => roles.value.map(({ id, label }) => ({ value: id, label })))

export function roleLabel(id: Role): string {
  return roles.value.find((role) => role.id === id)?.label ?? id
}

/** 这个角色有哪些权限点 id。 */
export function capabilitiesOf(id: Role): string[] {
  return roles.value.find((role) => role.id === id)?.grants ?? []
}

/** 有多少用户还用着这个角色——删角色之前必须看。 */
export function usersOf(id: Role): number {
  return users.value.filter((user) => user.role === id).length
}

/* ---------------------------------- 用户 ---------------------------------- */

export type UserInput = {
  name: string
  email: string
  role: Role
  active?: boolean
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function cleanUser(input: UserInput) {
  const name = input.name.trim()
  const email = input.email.trim()
  if (!name) throw new Error("请输入姓名")
  if (!email) throw new Error("请输入邮箱")
  if (!EMAIL.test(email)) throw new Error("邮箱格式不正确")
  if (!roles.value.some((role) => role.id === input.role)) {
    throw new Error("请选择一个存在的角色")
  }
  return { name, email, role: input.role, active: input.active ?? true }
}

function assertEmailFree(email: string, exceptId?: string) {
  const taken = users.value.some(
    (user) => user.id !== exceptId && user.email.toLowerCase() === email.toLowerCase(),
  )
  if (taken) throw new Error(`${email} 已经被其他用户使用`)
}

export function addUser(input: UserInput): User {
  const clean = cleanUser(input)
  assertEmailFree(clean.email)
  const user: User = { id: crypto.randomUUID(), ...clean }
  users.value = [user, ...users.value]
  return user
}

export function updateUser(id: string, input: UserInput): User {
  const current = users.value.find((user) => user.id === id)
  if (!current) throw new Error("这个用户已经不在了")
  const clean = cleanUser(input)
  assertEmailFree(clean.email, id)
  const next: User = { ...current, ...clean }
  users.value = users.value.map((user) => (user.id === id ? next : user))
  return next
}

export function removeUser(id: string) {
  users.value = users.value.filter((user) => user.id !== id)
}

/* ---------------------------------- 角色 ---------------------------------- */

export type RoleInput = {
  id: Role
  label: string
  note: string
  grants: string[]
}

/** 标识要能当 key 用：小写字母开头，后面只跟小写字母、数字和连字符。 */
const ROLE_ID = /^[a-z][a-z0-9-]{1,23}$/

function assertLabelFree(label: string, exceptId?: Role) {
  if (!label) throw new Error("请输入角色名称")
  const taken = roles.value.some((role) => role.id !== exceptId && role.label === label)
  if (taken) throw new Error(`角色「${label}」已经存在`)
}

export function addRole(input: RoleInput): RoleDef {
  const id = input.id.trim()
  const label = input.label.trim()
  assertLabelFree(label)
  if (!ROLE_ID.test(id)) {
    throw new Error("标识要小写字母开头，只含小写字母、数字和 -，2–24 位")
  }
  if (roles.value.some((role) => role.id === id)) {
    throw new Error(`标识 ${id} 已经存在`)
  }
  const role: RoleDef = { id, label, note: input.note.trim(), grants: [...input.grants] }
  roles.value = [...roles.value, role]
  return role
}

export function updateRole(
  id: Role,
  patch: { label: string; note: string; grants: string[] },
): RoleDef {
  const current = roles.value.find((role) => role.id === id)
  if (!current) throw new Error("这个角色已经不在了")
  const label = patch.label.trim()
  assertLabelFree(label, id)
  const next: RoleDef = {
    ...current,
    label,
    note: patch.note.trim(),
    grants: [...patch.grants],
  }
  roles.value = roles.value.map((role) => (role.id === id ? next : role))
  return next
}

/** 删角色之前先看有没有人还在用；有就让调用方先处理用户。 */
export function removeRole(id: Role) {
  const used = usersOf(id)
  if (used > 0) {
    throw new Error(`还有 ${used} 位用户是「${roleLabel(id)}」，先给他们换角色再删。`)
  }
  if (roles.value.length <= 1) throw new Error("至少要保留一个角色。")
  roles.value = roles.value.filter((role) => role.id !== id)
}

/** 测试用：把两个列表放回种子状态。 */
export function resetStore() {
  users.value = initialUsers.map((user) => ({ ...user }))
  roles.value = initialRoles.map((role) => ({ ...role, grants: [...role.grants] }))
}
