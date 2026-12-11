/**
 * A2UI basic catalog 的 `Icon.name` 枚举 → SVG path。
 *
 * 刻意不引图标库：这 59 个名字是协议的一部分，内联一张表约 6 KB，
 * 换掉的是「所有宿主都被迫多装一个图标包」。表内统一 24×24、2px 描边、圆端点。
 *
 * 不追求与 `@ui-sdk/core/web.css` 的 `--ui-icon-*` 逐像素对齐：那 10 个变量只是
 * core 部件「自己没拿到图标时」的私有兜底装饰（`mask` 画在伪元素上，未导出成 API），
 * 覆盖不了这里的枚举；本表还要供 a2ui-react / a2ui-svelte 复用，视觉基线应由协议和
 * 这张表决定，不绑定某个框架包的内部实现。
 *
 * 枚举清单以 `@a2ui/web_core` 的 basic catalog schema 为准，
 * `catalog.test.ts` 里有一条 parity 测试：schema 增删枚举而这里没跟上会直接失败。
 */

const CALENDAR_BOX = "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"
const CALENDAR_HEAD = "M8 2v4M16 2v4M3 10h18"
const PERSON = "M20 21a8 8 0 0 0-16 0M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0"
const PHONE = "M6.5 3h3l1.5 4-2 1.5a12 12 0 0 0 6.5 6.5L17 13l4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3z"
const HEART = "M12 20s-7-4.6-7-9.5A4 4 0 0 1 12 7a4 4 0 0 1 7 3.5C19 15.4 12 20 12 20z"
const EYE = "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
const SPEAKER = "M4 9h3l5-4v14l-5-4H4V9z"
const STAR = "M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8L12 3z"
const BELL = "M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6M10.5 20a2 2 0 0 0 3 0"
const SLASH = "M3 3l18 18"

export const ICON_PATHS = {
  accountCircle: PERSON,
  add: "M12 5v14M5 12h14",
  arrowBack: "M19 12H5M11 18l-6-6 6-6",
  arrowForward: "M5 12h14M13 6l6 6-6 6",
  attachFile: "M21 11.5 12.5 20a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7",
  calendarToday: `${CALENDAR_HEAD}${CALENDAR_BOX}M8 14h4v4H8z`,
  call: PHONE,
  camera: "M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z",
  check: "M20 6 9 17l-5-5",
  close: "M18 6 6 18M6 6l12 12",
  delete: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6",
  download: "M12 3v12M7 10l5 5 5-5M4 19h16",
  edit: "M4 20h4L20 8l-4-4L4 16v4z",
  event: `${CALENDAR_HEAD}${CALENDAR_BOX}M8 14h3M8 17h6`,
  error: "M12 3 2 21h20L12 3zM12 9v5M12 17h.01",
  fastForward: "M4 6l8 6-8 6V6zM12 6l8 6-8 6V6z",
  favorite: HEART,
  favoriteOff: `${HEART}${SLASH}`,
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17h.01",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  locationOn: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  lock: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM8 10V7a4 4 0 0 1 8 0v3",
  lockOpen: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM8 10V7a4 4 0 0 1 7.5-2",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  menu: "M4 7h16M4 12h16M4 17h16",
  moreVert: "M12 6h.01M12 12h.01M12 18h.01",
  moreHoriz: "M6 12h.01M12 12h.01M18 12h.01",
  notifications: BELL,
  notificationsOff: `${BELL}${SLASH}`,
  pause: "M9 5v14M15 5v14",
  payment: "M3 6h18v12H3zM3 10h18",
  person: PERSON,
  phone: PHONE,
  photo: "M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M17.5 9.5h.01",
  play: "M8 5l11 7-11 7V5z",
  print: "M7 8V3h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z",
  refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5",
  rewind: "M20 6l-8 6 8 6V6zM12 6l-8 6 8 6V6z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  send: "M4 12 21 4l-4 17-5-7-8-2z",
  settings:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  share:
    "M8 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9.8 10.7l4.4-2.4M9.8 13.3l4.4 2.4",
  shoppingCart:
    "M3 4h2l2.5 11h11L21 7H6M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  skipNext: "M5 5l10 7-10 7V5zM19 5v14",
  skipPrevious: "M19 5L9 12l10 7V5zM5 5v14",
  star: STAR,
  starHalf: `${STAR}M12 3v14.6`,
  starOff: `${STAR}${SLASH}`,
  stop: "M6 6h12v12H6z",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  visibility: EYE,
  visibilityOff: `${EYE}${SLASH}`,
  volumeDown: `${SPEAKER}M16 9a4 4 0 0 1 0 6`,
  volumeMute: SPEAKER,
  volumeOff: `${SPEAKER}M16 9l5 6M21 9l-5 6`,
  volumeUp: `${SPEAKER}M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12`,
  warning: "M12 3 2 21h20L12 3zM12 9v5M12 17h.01",
} as const

export type IconName = keyof typeof ICON_PATHS

export const ICON_NAMES = Object.keys(ICON_PATHS) as IconName[]

export function isIconName(value: unknown): value is IconName {
  return typeof value === "string" && Object.hasOwn(ICON_PATHS, value)
}

/**
 * `Icon.name` 的三种形态：枚举名、`{ svgPath }`、以及绑定求值后的结果。
 *
 * 返回 `undefined` 表示这个图标不该渲染（名字不认识、`svgPath` 不是字符串），
 * 由组件决定占位，而不是画一个错图。
 */
export function iconPathOf(value: unknown): string | undefined {
  if (isIconName(value)) return ICON_PATHS[value]
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const svgPath = (value as Record<string, unknown>).svgPath
    if (typeof svgPath === "string" && svgPath.trim()) return svgPath.trim()
  }
  return undefined
}
