import "./style.css"
import { seedDemo } from "./a2ui"
import { mountApp } from "./app"

seedDemo()

const root = document.getElementById("app")
if (!root) throw new Error("找不到 #app 挂载点")

mountApp(root)
