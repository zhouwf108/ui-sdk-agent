import { render } from "@solidjs/web"
import { App } from "./App"
import { a2ui, seedDemo } from "./a2ui"
import "./style.css"

seedDemo()

const { Provider } = a2ui

render(
  () => (
    <Provider>
      <App />
    </Provider>
  ),
  document.getElementById("root")!,
)
