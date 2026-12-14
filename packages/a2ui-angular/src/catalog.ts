/**
 * `@ui-sdk-a2ui/angular/catalog` 的兼容入口。
 *
 * catalog 的 schema、id 与落盘文档都由 core 包维护（Vue / React / Svelte 适配器共用同一份），
 * 这里只做转发，避免出现两份会漂移的定义。
 */
export * from "@ui-sdk-a2ui/core/catalog"
