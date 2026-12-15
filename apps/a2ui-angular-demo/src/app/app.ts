import { JsonPipe } from "@angular/common"
import { Component, DestroyRef, inject, signal } from "@angular/core"
import { createAgent } from "@ui-sdk/angular/agent"
import { A2uiSurface, uiSdkCatalog } from "@ui-sdk-a2ui/angular"
import { a2ui, actionLog, clearLog, errorLog, outboundLog, type LogKind } from "../a2ui.js"
import { demoSurfaces, extraMetric } from "../demo/surfaces.js"

const componentCount = uiSdkCatalog.components.size
// catalog 的 functions 映射里还有一个内部 `@index`，对外声明的函数是 14 个。
const functionCount = [...uiSdkCatalog.functions.keys()].filter((name) => !name.startsWith("@")).length

/**
 * demo 的壳层：surface 列表 + 宿主工具面板 + 日志。
 *
 * 这里只用宿主自己的 signal，不碰渲染器内部状态；A2UI 的 UI 全部交给
 * `<a2ui-surface>`，输入写回与 RPC 都由渲染器负责。
 */
@Component({
  selector: "demo-app",
  imports: [A2uiSurface, JsonPipe],
  templateUrl: "./app.html",
})
export class App {
  protected readonly surfaces = demoSurfaces
  protected readonly componentCount = componentCount
  protected readonly functionCount = functionCount

  protected readonly actionLog = actionLog
  protected readonly errorLog = errorLog
  protected readonly outboundLog = outboundLog

  protected readonly outputTitle = signal("输出")
  protected readonly output = signal("点右侧按钮：读取 dataModel、导出 agent 快照，或让 agent 自己填写表单。")

  readonly #agent = createAgent()

  constructor() {
    // 协议里的 Button action 不经过 Angular 事件树：订阅 store 的 action 流再驱动宿主逻辑。
    const stop = a2ui.store.subscribeActions((action) => {
      if (action.name === "reset-form") this.resetForm()
      if (action.name === "reset-customer") this.resetCustomer()
    })
    inject(DestroyRef).onDestroy(stop)
  }

  protected clear(kind: LogKind): void {
    clearLog(kind)
  }

  /** 出站信封里除 `version` 外的第一个键，就是消息类型。 */
  protected wireKind(message: Record<string, unknown>): string {
    return Object.keys(message).filter((key) => key !== "version")[0] ?? ""
  }

  private show(title: string, value: unknown): void {
    this.outputTitle.set(title)
    this.output.set(JSON.stringify(value, null, 2) ?? String(value))
  }

  /** 宿主视角读 dataModel：提交前检查表单就是这么做的。 */
  protected readAll(): void {
    const dump: Record<string, unknown> = {}
    for (const surface of demoSurfaces) dump[surface.id] = a2ui.store.readData(surface.id, "/")
    this.show("dataModel", dump)
  }

  /** 同一个界面在 agent bridge 里长什么样。 */
  protected async snapshot(): Promise<void> {
    this.show("agent.snapshot()", await this.#agent.snapshot())
  }

  /**
   * 让 agent 自己改控件。
   *
   * 走的是 ui-sdk 的 agent bridge：`ref` 用可访问名匹配，最终经部件的 API 写入，
   * 再落到 A2UI 的 dataModel 上 —— 与人工输入走同一条路。
   */
  protected async agentFill(): Promise<void> {
    const result = await this.#agent.act({
      steps: [
        { ref: "收件人", action: "setValue", args: ["agent 小助"] },
        { ref: "邮箱", action: "setValue", args: ["agent@example.com"] },
        { ref: "取货码", action: "setValue", args: ["123456"] },
        { ref: "我已阅读并同意配送条款", action: "setChecked", args: [true] },
      ],
    })
    this.show("agent.act()", result)
  }

  /** 演示 updateDataModel 驱动界面：List 模板会按新数组重排。 */
  protected addMetric(): void {
    const current = a2ui.store.readData("metrics", "/metrics")
    const next = Array.isArray(current) ? [...current, extraMetric] : [extraMetric]
    a2ui.process([{ version: "1.0", updateDataModel: { surfaceId: "metrics", path: "/metrics", value: next } }])
    this.show("updateDataModel /metrics", next)
  }

  /** 重置回初始 dataModel（逐字段写回，顺便验证受控值能被外部覆盖）。 */
  private resetSurface(surfaceId: string, title: string): void {
    const surface = demoSurfaces.find((item) => item.id === surfaceId)
    if (!surface) return
    a2ui.process(
      Object.entries(surface.dataModel).map(([key, value]) => ({
        version: "1.0",
        updateDataModel: { surfaceId: surface.id, path: `/${key}`, value: structuredClone(value) },
      })),
    )
    this.show(title, surface.dataModel)
  }

  protected resetForm(): void {
    this.resetSurface("checkout", "reset")
  }

  /** 只清掉 agent 回写的结果，保留输入框里的客户号。 */
  protected resetCustomer(): void {
    const surface = demoSurfaces.find((item) => item.id === "rpc")
    if (!surface) return
    for (const key of ["customerName", "customerTier"]) {
      a2ui.process([
        {
          version: "1.0",
          updateDataModel: { surfaceId: surface.id, path: `/${key}`, value: structuredClone(surface.dataModel[key]) },
        },
      ])
    }
    this.show("reset-customer", surface.dataModel)
  }

  protected clearOutput(): void {
    this.output.set("")
  }
}
