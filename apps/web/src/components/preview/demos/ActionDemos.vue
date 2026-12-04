<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/vue/menu"
import { Menubar } from "@ui-sdk/vue/menubar"
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from "@ui-sdk/vue/pagination"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/vue/segmented-control"
import { Toggle, ToggleGroup } from "@ui-sdk/vue/toggle"
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "@ui-sdk/vue/toolbar"
import { ref } from "vue"
import DemoCard from "../DemoCard.vue"

const lastAction = ref("")

/** Menu 的 @action 给出被选中的 value；示例里只把它显示出来。 */
function onMenuAction(details: unknown) {
  const value =
    details && typeof details === "object" && "value" in details
      ? (details as { value: unknown }).value
      : details
  lastAction.value = String(value ?? "")
}
</script>

<template>
  <section id="actions" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">按钮与操作</h2>
      <p class="text-xs" style="color: var(--ui-muted-foreground)">
        所有可点的东西都是 ui-sdk 组件，agent 在快照里同样能看到。
      </p>
    </header>

    <DemoCard name="Button" note="留空是描边按钮，data-variant=&quot;solid&quot; 是主按钮">
      <Button>次要</Button>
      <Button data-variant="solid">主要</Button>
      <Button disabled>禁用</Button>
      <span class="text-[11px]" style="color: var(--ui-muted-foreground)">高度、内边距都来自 --ui-spacing</span>
    </DemoCard>

    <DemoCard name="Toggle / Toggle Group" note="aria-pressed 表示按下状态，组内用方向键移动">
      <Toggle aria-label="收藏">收藏</Toggle>
      <ToggleGroup aria-label="对齐方式">
        <Toggle value="left">左</Toggle>
        <Toggle value="center">中</Toggle>
        <Toggle value="right">右</Toggle>
      </ToggleGroup>
    </DemoCard>

    <DemoCard name="Segmented Control" note="背后有一块跟着选中项滑动的指示器">
      <SegmentedControl aria-label="视图" default-value="list">
        <SegmentedControlIndicator />
        <SegmentedControlItem value="list">列表</SegmentedControlItem>
        <SegmentedControlItem value="grid">网格</SegmentedControlItem>
        <SegmentedControlItem value="board">看板</SegmentedControlItem>
      </SegmentedControl>
    </DemoCard>

    <DemoCard name="Toolbar" note="整条工具栏只有一个 Tab 停留点">
      <Toolbar aria-label="格式">
        <ToolbarGroup aria-label="历史">
          <ToolbarButton>撤销</ToolbarButton>
          <ToolbarButton>重做</ToolbarButton>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarButton>插入链接</ToolbarButton>
        <ToolbarButton>对齐</ToolbarButton>
      </Toolbar>
    </DemoCard>

    <DemoCard name="Menu" note="菜单项用 value 标识，选择后从 @action 拿结果">
      <Menu @action="onMenuAction">
        <MenuTrigger>操作</MenuTrigger>
        <MenuContent>
          <MenuItem value="rename">重命名</MenuItem>
          <MenuItem value="duplicate">复制一份</MenuItem>
          <MenuSeparator />
          <MenuItem value="delete">删除</MenuItem>
        </MenuContent>
      </Menu>
      <output class="text-xs" style="color: var(--ui-muted-foreground)">
        {{ lastAction ? `刚刚选了：${lastAction}` : "还没有选择" }}
      </output>
    </DemoCard>

    <DemoCard name="Menubar" note="多个菜单共享一个 Tab 停留点，左右方向键切换">
      <Menubar aria-label="应用菜单">
        <Menu>
          <MenuTrigger>文件</MenuTrigger>
          <MenuContent>
            <MenuItem value="new">新建</MenuItem>
            <MenuItem value="open">打开</MenuItem>
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger>编辑</MenuTrigger>
          <MenuContent>
            <MenuItem value="undo">撤销</MenuItem>
            <MenuItem value="redo">重做</MenuItem>
          </MenuContent>
        </Menu>
      </Menubar>
    </DemoCard>

    <DemoCard name="Pagination" note="列表的默认插槽给出页码与省略号位置" stack>
      <Pagination aria-label="分页" :page-count="12">
        <PaginationList v-slot="{ state }">
          <PaginationItem>
            <PaginationPrevious aria-label="上一页" />
          </PaginationItem>
          <PaginationItem v-for="item in state.items" :key="item">
            <PaginationLink v-if="typeof item === 'number'" :page="item" />
            <PaginationEllipsis v-else />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext aria-label="下一页" />
          </PaginationItem>
        </PaginationList>
      </Pagination>
    </DemoCard>
  </section>
</template>
