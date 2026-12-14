/**
 * Svelte 编译器与 vite 插件共用这份配置。
 *
 * 渲染器不依赖预处理器：源码是 `.svelte` + `.svelte.ts`，模板里没有
 * 需要额外语法的 DSL；`svelte-package` 只把 `.svelte` 原样转发，`.ts` 编译成 JS。
 */
/** @type {import("@sveltejs/vite-plugin-svelte").SvelteConfig} */
export default {}
