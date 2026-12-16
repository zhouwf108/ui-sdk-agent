import { createApp } from "vue"
import "./style.css"
import App from "./App.vue"
import { loadHealth } from "./app/model"
import { a2ui } from "./scenarios/a2ui-chat/a2ui"

const app = createApp(App)
// `use` 只做两件事：provide 渲染器上下文、全局注册 A2uiSurface。
app.use(a2ui)
app.mount("#app")

void loadHealth()
