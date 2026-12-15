import { mount } from "svelte"
import App from "./App.svelte"
import { seedDemo } from "./a2ui.svelte"
import "./style.css"

seedDemo()

const app = mount(App, { target: document.getElementById("root")! })

export default app
