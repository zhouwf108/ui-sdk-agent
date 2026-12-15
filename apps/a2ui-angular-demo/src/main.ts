import { provideZonelessChangeDetection } from "@angular/core"
import { bootstrapApplication } from "@angular/platform-browser"
import { provideA2ui } from "@ui-sdk-a2ui/angular"
import { a2ui, seedDemo } from "./a2ui.js"
import { App } from "./app/app.js"

seedDemo()

bootstrapApplication(App, {
  providers: [provideA2ui(a2ui), provideZonelessChangeDetection()],
}).catch((error: unknown) => {
  // 启动失败时把原因留在页面上，避免只看到一片空白。
  const host = document.getElementById("root")
  if (host) host.textContent = error instanceof Error ? error.message : String(error)
  throw error
})
