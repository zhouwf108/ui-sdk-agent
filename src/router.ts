import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router"
import UserManagement from "@/components/UserManagement.vue"
import ComponentsView from "@/views/ComponentsView.vue"
import RolesView from "@/views/RolesView.vue"

export const routes: RouteRecordRaw[] = [
  { path: "/", redirect: "/users" },
  {
    path: "/users",
    name: "users",
    component: UserManagement,
    meta: { title: "用户管理" },
  },
  {
    path: "/roles",
    name: "roles",
    component: RolesView,
    meta: { title: "角色管理" },
  },
  {
    path: "/preview",
    name: "preview",
    component: ComponentsView,
    meta: { title: "组件预览" },
  },
  // 未知地址回用户管理，别留白页
  { path: "/:pathMatch(.*)*", redirect: "/users" },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.afterEach((to) => {
  const title = typeof to.meta.title === "string" ? to.meta.title : ""
  document.title = title ? `${title} · ui-sdk` : "ui-sdk · Vue 3 + Vite + Tailwind"
})
