import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { peekValue } from "./adapter"
import type { ComponentNode } from "./adapter"
import { readNodeProps } from "./binding"
import { UI_SDK_CATALOG_ID, uiSdkCatalog, uiSdkCatalogJson } from "./catalog/catalog"
import {
  buttonStyle,
  captionStyle,
  cardStyle,
  chipStyle,
  chipsGroupStyle,
  errorSlotStyle,
  imageVariantStyle,
  invalidFieldStyle,
  videoStyle,
} from "./defaults"
import { ICON_NAMES, ICON_PATHS, iconPathOf } from "./icons"
import { hasFieldContent } from "./inputs"
import { listStyle, stackStyle, withWeight } from "./layout"
import { A2uiSurfaceStore } from "./surface"
import { revealOf, validationOf } from "./validation"
import type { A2uiAction } from "./types"

function textOf(node: ComponentNode | undefined): unknown {
  if (!node) return undefined
  return readNodeProps(peekValue(node.props)).values.text
}

function surface(components: unknown[], dataModel: Record<string, unknown> = {}) {
  const actions: A2uiAction[] = []
  const store = new A2uiSurfaceStore({
    onAction: (action) => {
      actions.push(action)
    },
  })
  store.process([
    {
      version: "1.0",
      createSurface: { surfaceId: "main", catalogId: UI_SDK_CATALOG_ID, dataModel, components },
    },
  ])
  return { store, actions }
}

describe("A2uiSurfaceStore", () => {
  it("创建 surface 后能拿到根节点，删除后清空", () => {
    const { store } = surface([{ id: "root", component: "Text", text: "hello" }])
    expect(store.getRoot("main")?.type).toBe("Text")
    expect(textOf(store.getRoot("main"))).toBe("hello")

    store.process([{ version: "1.0", deleteSurface: { surfaceId: "main" } }])
    expect(store.getRoot("main")).toBeUndefined()
    expect(store.hasSurface("main")).toBe(false)
    store.dispose()
  })

  it("updateComponents 就地替换节点，updateDataModel 驱动力学绑定", () => {
    const { store } = surface(
      [
        { id: "root", component: "Column", children: ["title"] },
        { id: "title", component: "Text", text: { "@path": "/name" } },
      ],
      { name: "Ada" },
    )

    const column = store.getRoot("main")
    const title = readNodeProps(peekValue(column!.props)).values.children as ComponentNode[]
    expect(title.map((node) => textOf(node))).toEqual(["Ada"])

    store.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/name", value: "Grace" } }])
    expect(title.map((node) => textOf(node))).toEqual(["Grace"])

    store.process([
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "main",
          components: [{ id: "title", component: "Text", text: "replaced" }],
        },
      },
    ])
    const replaced = readNodeProps(peekValue(store.getRoot("main")!.props)).values.children as ComponentNode[]
    expect(replaced.map((node) => textOf(node))).toEqual(["replaced"])
    store.dispose()
  })

  it("缺 value 的 updateDataModel 半成品被丢掉，不会清空数据模型", () => {
    const errors: unknown[] = []
    const { store } = surface(
      [
        { id: "root", component: "Column", children: ["title", "name"] },
        { id: "title", component: "Text", text: { "@path": "/dict/name" } },
        {
          id: "name",
          component: "TextField",
          label: "字典名称",
          value: { "@path": "/dict/name" },
          // 用户那 6 条 EXPRESSION_ERROR 就来自这种字段：数据模型被清空后，
          // `{"@path":"/dict/name"}` 解析成 undefined，zod 报 path: ["value"] Required。
          "@checks": [
            {
              condition: { "@call": "required", args: { value: { "@path": "/dict/name" } } },
              message: "请填写字典名称",
            },
          ],
        },
      ],
      { dict: { name: "用户性别" }, items: [{ label: "a" }] },
    )
    store.subscribeErrors((issue) => errors.push(issue))

    const title = () =>
      textOf((readNodeProps(peekValue(store.getRoot("main")!.props)).values.children as ComponentNode[])[0])
    expect(title()).toBe("用户性别")

    // 流式解析器最早发的那一帧：只有 surfaceId，没有 value。照 web_core 的语义
    // （无 path = 整份数据模型）套上去会把根设成 undefined —— 表单被清空、所有 `@path`
    // 绑定取不到值、`@checks` 里的 required / regex 随后报 EXPRESSION_ERROR。
    store.process([{ version: "1.0", updateDataModel: { surfaceId: "main" } }])
    expect(store.readData("main", "/dict/name")).toBe("用户性别")
    expect(title()).toBe("用户性别")
    expect(errors).toEqual([])

    // 列表更新要整份写（协议路径是 RFC 6901 指针，没有 JSON Patch 的 `-`）。
    store.process([
      {
        version: "1.0",
        updateDataModel: { surfaceId: "main", path: "/items", value: [{ label: "a" }, { label: "b" }] },
      },
    ])
    expect(store.readData("main", "/items")).toEqual([{ label: "a" }, { label: "b" }])

    // 真用了 `-` 会明确报错，而不是静默丢一行 —— 模型写错时能看见。
    store.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/items/-", value: { label: "c" } } }])
    expect(errors.length).toBeGreaterThan(0)
    store.dispose()
  })

  it("deferTopology：中间帧带悬空引用也能落地，渲染端把它画成占位", () => {
    const errors: { code: string; message: string }[] = []
    const store = new A2uiSurfaceStore({ deferTopology: true, onError: (issue) => errors.push(issue) })
    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: UI_SDK_CATALOG_ID,
          components: [
            { id: "root", component: "Column", children: ["a"] },
            { id: "a", component: "Text", text: "A" },
          ],
        },
      },
    ])

    // 模型边写边发：root 先改完，被它引用的 b 还没生成。
    store.process([
      {
        version: "1.0",
        updateComponents: { surfaceId: "main", components: [{ id: "root", component: "Column", children: ["a", "b"] }] },
      },
    ])
    expect(errors).toEqual([])
    const partial = readNodeProps(peekValue(store.getRoot("main")!.props)).values.children as ComponentNode[]
    // 整帧不再被丢弃：root 已经换成两个子节点，缺的那个由 web_core 解析成占位。
    expect(partial.map((node) => node.type)).toEqual(["Text", "Placeholder"])

    // b 到了，占位换成真组件。
    store.process([
      { version: "1.0", updateComponents: { surfaceId: "main", components: [{ id: "b", component: "Text", text: "B" }] } },
    ])
    store.checkTopology()
    expect(errors).toEqual([])
    const done = readNodeProps(peekValue(store.getRoot("main")!.props)).values.children as ComponentNode[]
    expect(done.map((node) => textOf(node))).toEqual(["A", "B"])
    store.dispose()
  })

  it("deferTopology：父节点重写留下的旧组件不算错，新增后不可达才报", () => {
    const errors: { code: string; message: string }[] = []
    const store = new A2uiSurfaceStore({ deferTopology: true, onError: (issue) => errors.push(issue) })
    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: UI_SDK_CATALOG_ID,
          components: [
            { id: "root", component: "Column", children: ["a", "old"] },
            { id: "a", component: "Text", text: "A" },
            { id: "old", component: "Text", text: "OLD" },
          ],
        },
      },
    ])

    // 改结构：root 只引用 a，old 留在原处。协议没有任何消息能删除单个组件，
    // 官方 agent 的 `checkTopology` 也明确接受这种残留。
    store.process([
      { version: "1.0", updateComponents: { surfaceId: "main", components: [{ id: "root", component: "Column", children: ["a"] }] } },
    ])
    store.checkTopology()
    expect(errors).toEqual([])

    // 新增的组件不可达才是错：收尾时报出来，且把它认成 INTEGRITY_ERROR。
    store.process([
      { version: "1.0", updateComponents: { surfaceId: "main", components: [{ id: "lost", component: "Text", text: "L" }] } },
    ])
    expect(errors).toEqual([])
    store.checkTopology()
    expect(errors.map((issue) => issue.code)).toEqual(["INTEGRITY_ERROR"])
    expect(errors[0].message).toContain("'lost' is not reachable from 'root'")
    store.dispose()
  })

  it("同一条错误只报一次（surface 与组级通道不重复派发）", () => {
    const errors: { code: string; message: string }[] = []
    const store = new A2uiSurfaceStore({ onError: (issue) => errors.push(issue) })
    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: UI_SDK_CATALOG_ID,
          components: [
            { id: "root", component: "Column", children: ["missing"] },
            { id: "other", component: "Text", text: "x" },
          ],
        },
      },
    ])
    expect(errors.map((issue) => issue.code)).toEqual(["INTEGRITY_ERROR"])
    store.dispose()
  })

  it("一次投递里同一条错误只报一次（binder 会把 @checks 求值两遍）", () => {
    const errors: { code: string; message: string }[] = []
    const store = new A2uiSurfaceStore({ onError: (issue) => errors.push(issue) })
    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: UI_SDK_CATALOG_ID,
          // `@checks` 引用的 /dictCode 不在数据模型里：required 拿到的 value 是 undefined，
          // web_core 的 `RequiredApi` 会据此抛 EXPRESSION_ERROR。这个错是"数据还没就绪"
          // 的信号，保留；但同一次投递里求值两遍不该刷两条一样的红字。
          dataModel: {},
          components: [
            {
              id: "root",
              component: "TextField",
              label: "字典编码",
              value: { "@path": "/dictCode" },
              "@checks": [
                { condition: { "@call": "required", args: { value: { "@path": "/dictCode" } } }, message: "必填" },
              ],
            },
          ],
        },
      },
    ])
    expect(store.getRoot("main")).toBeDefined()
    expect(errors.map((issue) => issue.code)).toEqual(["EXPRESSION_ERROR"])
    store.dispose()
  })

  it("action 闭包带上 name / context / sourceComponentId / surfaceId", async () => {
    const { store, actions } = surface(
      [
        { id: "root", component: "Column", children: ["btn"] },
        {
          id: "btn",
          component: "Button",
          child: "label",
          action: { event: { name: "submit", context: { who: { "@path": "/name" } } } },
        },
        { id: "label", component: "Text", text: "Go" },
      ],
      { name: "Ada" },
    )

    const column = store.getRoot("main")
    const button = (readNodeProps(peekValue(column!.props)).values.children as ComponentNode[])[0]
    const action = readNodeProps(peekValue(button.props)).values.action
    expect(typeof action).toBe("function")

    await (action as () => Promise<void>)()
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      name: "submit",
      surfaceId: "main",
      sourceComponentId: "btn",
      context: { who: "Ada" },
    })
    store.dispose()
  })

  it("catalog 白名单外的组件被拒绝并回报错误，不产生半棵树", () => {
    const errors: { code: string; message: string }[] = []
    const store = new A2uiSurfaceStore({ onError: (issue) => errors.push(issue) })
    store.process([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: UI_SDK_CATALOG_ID,
          components: [
            { id: "root", component: "Column", children: ["unknown"] },
            { id: "unknown", component: "Select" },
          ],
        },
      },
    ])

    expect(store.getRoot("main")).toBeUndefined()
    expect(errors).toHaveLength(1)
    expect(errors[0].message).toContain("Select")
    store.dispose()
  })

  it("@checks 由 binder 求值，inValid / 文案注入组件属性", () => {
    const { store } = surface(
      [
        {
          id: "root",
          component: "TextField",
          label: "Email",
          value: { "@path": "/email" },
          "@checks": [
            {
              condition: { "@call": "length", args: { value: { "@path": "/email" }, min: 3 } },
              message: "太短了",
            },
          ],
        },
      ],
      { email: "a" },
    )

    const props = readNodeProps(peekValue(store.getRoot("main")!.props))
    expect(props.values.isValid).toBe(false)
    expect(props.values.validationErrors).toEqual(["太短了"])

    store.process([{ version: "1.0", updateDataModel: { surfaceId: "main", path: "/email", value: "abc" } }])
    expect(readNodeProps(peekValue(store.getRoot("main")!.props)).values.isValid).toBe(true)
    store.dispose()
  })

  it("受控写回只改 dataModel，本地不存副本", () => {
    const { store } = surface(
      [{ id: "root", component: "TextField", label: "Name", value: { "@path": "/name" } }],
      { name: "Ada" },
    )
    const props = readNodeProps(peekValue(store.getRoot("main")!.props))
    expect(props.setters.value).toBeTypeOf("function")

    props.setters.value("Grace")
    expect(store.readData("main", "/name")).toBe("Grace")
    expect(readNodeProps(peekValue(store.getRoot("main")!.props)).values.value).toBe("Grace")
    store.dispose()
  })

  it("字面量属性没有 setter，写回返回 false 而不是静默生效", () => {
    const { store } = surface([{ id: "root", component: "Text", text: "fixed" }])
    expect(readNodeProps(peekValue(store.getRoot("main")!.props)).setters.text).toBeUndefined()
    store.dispose()
  })

  it("空字段的 @checks 失败不立刻显示，写过值或本身有内容才显示", () => {
    const validation = validationOf({ isValid: false, validationErrors: ["请填写金额"], value: "" })
    expect(validation.valid).toBe(false)

    // 刚生成的空表单：没碰过、没内容 → 不红、不出文案。
    expect(revealOf(validation, false, "")).toEqual({ invalid: undefined, message: undefined })
    // 用户写过（哪怕又清空了）→ 显示。
    expect(revealOf(validation, true, "")).toEqual({ invalid: true, message: "请填写金额" })
    // agent 预填了一个不合法但非空的值 → 立刻显示。
    expect(revealOf(validation, false, "12")).toEqual({ invalid: true, message: "请填写金额" })

    // 校验通过后一律不显示，哪怕已经碰过。
    const ok = validationOf({ isValid: true, validationErrors: [] })
    expect(revealOf(ok, true, "12")).toEqual({ invalid: undefined, message: undefined })
  })

  it("hasFieldContent 只把真空值当成没有内容", () => {
    expect(hasFieldContent("")).toBe(false)
    expect(hasFieldContent("  ")).toBe(false)
    expect(hasFieldContent([])).toBe(false)
    expect(hasFieldContent(false)).toBe(false)
    expect(hasFieldContent(null)).toBe(false)
    expect(hasFieldContent(undefined)).toBe(false)

    expect(hasFieldContent("a")).toBe(true)
    expect(hasFieldContent(0)).toBe(true)
    expect(hasFieldContent(true)).toBe(true)
    expect(hasFieldContent(["normal"])).toBe(true)
  })
})

describe("catalog", () => {
  it("运行时 catalog 与发布的 JSON 组件名一致", () => {
    const json = uiSdkCatalogJson()
    const fromJson = Object.keys(json.components as Record<string, unknown>).sort()
    const fromCode = [...uiSdkCatalog.components.keys()].sort()
    expect(fromCode).toEqual(fromJson)
    expect(fromCode).toHaveLength(18)
    expect(Object.keys(json.functions as Record<string, unknown>)).toHaveLength(14)
  })

  it("Icon 的枚举表与 catalog schema 一一对应", () => {
    const json = uiSdkCatalogJson()
    type Schema = { properties: { name: { oneOf: { enum?: string[] }[] } } }
    const icon = (json.components as Record<string, Schema>).Icon
    const fromSchema = icon.properties.name.oneOf.find((branch) => branch.enum)?.enum ?? []
    expect([...ICON_NAMES].sort()).toEqual([...fromSchema].sort())
    expect(fromSchema).toHaveLength(59)
  })
})

describe("icons", () => {
  it("枚举名、svgPath 两种形态都能取到路径，未知名不误画", () => {
    expect(iconPathOf("home")).toBe(ICON_PATHS.home)
    expect(iconPathOf({ svgPath: "M0 0h24" })).toBe("M0 0h24")
    expect(iconPathOf("noSuchIcon")).toBeUndefined()
    expect(iconPathOf({ svgPath: 42 })).toBeUndefined()
    expect(iconPathOf(undefined)).toBeUndefined()
  })
})

describe("最小几何（协议表达不出来的部分）", () => {
  it("Column / Row / List 都有间距，且可被 --a2ui-gap 与按容器分档的变量接管", () => {
    const column = stackStyle({}, "column")
    expect(column["flex-direction"]).toBe("column")
    expect(column.gap).toContain("var(--a2ui-column-gap")
    expect(stackStyle({}, "row").gap).toContain("var(--a2ui-row-gap")
    expect(listStyle({}).gap).toContain("var(--a2ui-list-gap")

    // 三级回退：分档变量 → 统一变量 → 4px 栅格的三倍，任何一级都能单独接管。
    for (const style of [column, stackStyle({}, "row"), listStyle({})]) {
      expect(style.gap).toContain("var(--a2ui-gap")
      expect(style.gap).toContain("var(--ui-spacing")
    }

    // List 横向 / 竖向都不退回 Row / Column 那一档，否则列表会被并排字段的间距带跑。
    expect(listStyle({ direction: "horizontal" }).gap).toBe(listStyle({}).gap)
  })

  it("Card 给内边距与描边，全部走 --a2ui-card-* 变量", () => {
    const style = cardStyle()
    expect(style.padding).toContain("var(--a2ui-card-padding")
    expect(style["border-width"]).toContain("var(--a2ui-card-border-width")
    expect(style["border-color"]).toContain("var(--a2ui-card-border-color")
    expect(style["border-radius"]).toContain("var(--a2ui-card-border-radius")
  })

  it("错误槽是一行高，出现/消失不改变字段高度", () => {
    const style = errorSlotStyle()
    expect(style["min-height"]).toContain("var(--ui-font-size")
    expect(style["min-height"]).toContain("var(--ui-line-height")
  })

  it("Column 撑满一行，List 不继承这个宽度", () => {
    expect(stackStyle({}, "column").width).toContain("var(--a2ui-column-width")
    expect(stackStyle({}, "row").width).toBeUndefined()
    expect(listStyle({ direction: "vertical" }).width).toBeUndefined()
    expect(listStyle({ direction: "horizontal" }).width).toBeUndefined()
  })

  it("带 weight 的 Column 不铺满：铺满会让 flex 按 basis 等比收缩，比例失效", () => {
    // Row 里两个 weight 2:1 的 Column，若各自 `width: 100%`，剩余空间为负，
    // 走 flex-shrink 按 basis 等比收缩 → 渲染成 1:1。
    expect(stackStyle({ weight: 2 }, "column").width).toBeUndefined()
    expect(withWeight(stackStyle({ weight: 2 }, "column"), 2)["flex-grow"]).toBe("2")
    // 非数字（绑定未解析、字符串）按无 weight 处理。
    expect(stackStyle({ weight: "2" }, "column").width).toContain("var(--a2ui-column-width")
  })

  it("borderless 由渲染器补最小几何，其余变体交给部件", () => {
    const borderless = buttonStyle("borderless")
    expect(borderless?.background).toContain("var(--a2ui-button-borderless-background")
    expect(borderless?.padding).toContain("var(--a2ui-button-borderless-padding")
    // 描边必须是长写：`border` 简写带 `var()` 时部分 CSSOM 会丢掉整条内联样式。
    expect(borderless?.["border-width"]).toContain("var(--a2ui-button-borderless-border-width")
    expect(borderless?.border).toBeUndefined()
    expect(borderless?.color).toContain("var(--ui-primary")
    // default / primary 不入侵：primary 走部件自己的 data-variant="solid"。
    expect(buttonStyle("default")).toBeUndefined()
    expect(buttonStyle("primary")).toBeUndefined()
    expect(buttonStyle(undefined)).toBeUndefined()
  })

  it("caption 与底座的小字同档，颜色取次要文字色", () => {
    const style = captionStyle()
    expect(style["font-size"]).toContain("var(--ui-font-size")
    expect(style.color).toContain("var(--ui-muted-foreground")
  })

  it("Image 六个 variant 都有尺寸，mediumFeature 不入侵", () => {
    expect(imageVariantStyle("icon")?.width).toContain("var(--a2ui-image-icon-size")
    expect(imageVariantStyle("avatar")?.width).toContain("var(--a2ui-image-avatar-size")
    expect(imageVariantStyle("avatar")?.["border-radius"]).toBe("50%")
    expect(imageVariantStyle("smallFeature")?.["max-width"]).toContain("var(--a2ui-image-small-feature-size")
    expect(imageVariantStyle("largeFeature")?.["max-height"]).toContain("var(--a2ui-image-large-feature-size")
    expect(imageVariantStyle("header")?.height).toContain("var(--a2ui-image-header-size")
    // 尺寸锚在 4px 栅格上，宿主换 --ui-spacing 时整族一起走。
    expect(imageVariantStyle("avatar")?.width).toContain("var(--ui-spacing")
    expect(imageVariantStyle("mediumFeature")).toBeUndefined()
    expect(imageVariantStyle("nonsense")).toBeUndefined()
  })

  it("Video 撑满容器并去掉基线缝", () => {
    const style = videoStyle()
    expect(style.width).toContain("var(--a2ui-video-width")
    expect(style.display).toBe("block")
    expect(style["max-width"]).toBe("100%")
  })

  it("invalid 时补齐底座漏掉的两处：数字框红边、盒子式控件的聚焦环染红", () => {
    // 数字框在底座里没有 [data-invalid] 分支，必填只红提示文字。
    const style = invalidFieldStyle(true)!
    expect(style["border-color"]).toContain("var(--a2ui-invalid-border")
    // 日期 / 时间 / 密码的聚焦环固定画 --ui-ring 实心色，会把 1px 红边淹掉。
    expect(style["outline-color"]).toContain("color-mix(in oklab")
    expect(style["outline-color"]).toContain("20%")
    // 描边必须长写：`border` 简写带 var() 时部分 CSSOM 会丢掉整条内联样式。
    expect(style.border).toBeUndefined()
    // 校验通过时不入侵，边框与聚焦环仍归底座。
    expect(invalidFieldStyle(undefined)).toBeUndefined()
  })

  it("chips 只补换行与间距，外观仍归底座的 Toggle", () => {
    const group = chipsGroupStyle()
    expect(group["flex-wrap"]).toBe("wrap")
    expect(group.gap).toContain("var(--a2ui-choicepicker-gap")
    // 分段控件为拼接留的 1px 起始内边距会让换行后的首块错位。
    expect(group["padding-inline-start"]).toBe("0")
    const chip = chipStyle()
    expect(chip["margin-inline-start"]).toBe("0")
    expect(chip["border-radius"]).toContain("var(--ui-radius")
    // 颜色与选中态不在这里描述：那是 [data-slot="toggle"][data-pressed] 的职责。
    expect(chip.background).toBeUndefined()
    expect(chip.color).toBeUndefined()
  })
})

describe("框架无关约束", () => {
  const coreDir = path.dirname(fileURLToPath(import.meta.url))

  function walk(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full, out)
      else if (/\.(ts|vue|json)$/.test(entry.name)) out.push(full)
    }
    return out
  }

  it("packages/a2ui-core/src/** 不得出现 vue 依赖或 .vue 引用", () => {
    const offenders: string[] = []
    for (const file of walk(coreDir)) {
      if (file.endsWith(".json")) continue
      const source = fs.readFileSync(file, "utf8")
      if (/^\s*(import|export)[^\n]*from\s+["']vue["']/m.test(source) || /^\s*(import|export)[^\n]*from\s+["'][^"']*\.vue["']/m.test(source)) {
        offenders.push(path.relative(coreDir, file))
      }
    }
    expect(offenders).toEqual([])
  })
})
