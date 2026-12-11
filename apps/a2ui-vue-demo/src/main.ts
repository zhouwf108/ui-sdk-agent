import { createApp } from "vue"
import App from "./App.vue"
import { a2ui, seedDemo } from "./a2ui"
import "./style.css"

seedDemo()

createApp(App).use(a2ui).mount("#app")
