/**
 * 类型、权限点和种子数据。
 *
 * 运行期状态在 `store.ts`：这里是"开局长什么样"，不是"现在是什么"。
 */

/** 角色标识是自由字符串——角色可以被增删，不再是一个固定的联合类型。 */
export type Role = string

export type User = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
}

/** 一个权限点：id 稳定、name 给人看。 */
export type Capability = {
  id: string
  name: string
}

/** 角色定义。`grants` 存权限点 id，顺序无所谓。 */
export type RoleDef = {
  id: Role
  label: string
  note: string
  grants: string[]
}

/** 权限点是应用的固定词汇表，角色只是挑选其中若干项。 */
export const CAPABILITIES: Capability[] = [
  { id: "view-users", name: "查看用户列表" },
  { id: "create-users", name: "新增用户" },
  { id: "change-role", name: "修改用户角色" },
  { id: "deactivate-user", name: "停用用户" },
  { id: "manage-roles", name: "管理角色定义" },
]

export const initialRoles: RoleDef[] = [
  {
    id: "admin",
    label: "管理员",
    note: "可以管理用户与角色，也能停用账号。",
    grants: CAPABILITIES.map((item) => item.id),
  },
  {
    id: "editor",
    label: "编辑",
    note: "可以查看与新增用户，不能改角色或停用账号。",
    grants: ["view-users", "create-users"],
  },
  {
    id: "viewer",
    label: "只读",
    note: "只能查看用户列表。",
    grants: ["view-users"],
  },
]

export const initialUsers: User[] = [
  { id: "u-1", name: "林书言", email: "shuyan.lin@example.com", role: "admin", active: true },
  { id: "u-2", name: "陈可", email: "ke.chen@example.com", role: "editor", active: true },
  { id: "u-3", name: "赵一鸣", email: "yiming.zhao@example.com", role: "viewer", active: false },
  { id: "u-4", name: "孙雅", email: "ya.sun@example.com", role: "editor", active: true },
  { id: "u-5", name: "吴桐", email: "tong.wu@example.com", role: "viewer", active: true },
]
