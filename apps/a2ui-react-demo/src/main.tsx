import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import { a2ui, seedDemo } from "./a2ui"
import "./style.css"

seedDemo()

const { Provider } = a2ui

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider>
      <App />
    </Provider>
  </StrictMode>,
)
