<script setup lang="ts">
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@ui-sdk/vue/accordion"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
} from "@ui-sdk/vue/carousel"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/vue/collapsible"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@ui-sdk/vue/navigation-menu"
import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/vue/resizable"
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/vue/scroll-area"
import { Separator } from "@ui-sdk/vue/separator"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/vue/tabs"
import { Tree, TreeGroup, TreeItem, TreeItemIndicator, TreeItemLabel } from "@ui-sdk/vue/tree"
import DemoCard from "../DemoCard.vue"
</script>

<template>
  <section id="nav" class="flex scroll-mt-4 flex-col">
    <header class="flex flex-col gap-1 pb-4 pt-8">
      <h2 class="text-base font-semibold tracking-tight" style="color: var(--ui-foreground)">导航与结构</h2>
      <p class="text-xs" style="color: var(--ui-muted-foreground)">
        键盘：方向键在选项间移动，Home / End 到头尾，Esc 收起浮层。
      </p>
    </header>

    <DemoCard name="Tabs" note="一个列表一个停留点，方向键切换面板" stack>
      <Tabs default-value="account" class="w-80">
        <TabsList aria-label="设置">
          <TabsTab value="account">资料</TabsTab>
          <TabsTab value="password">密码</TabsTab>
          <TabsTab value="billing">账单</TabsTab>
        </TabsList>
        <TabsPanel value="account" class="pt-3 text-xs" style="color: var(--ui-muted-foreground)">
          这里改名字、头像和简介。
        </TabsPanel>
        <TabsPanel value="password" class="pt-3 text-xs" style="color: var(--ui-muted-foreground)">
          密码至少 12 位，建议配合二次验证。
        </TabsPanel>
        <TabsPanel value="billing" class="pt-3 text-xs" style="color: var(--ui-muted-foreground)">
          下个账期在 12 月 1 日，当前用的是团队版。
        </TabsPanel>
      </Tabs>
    </DemoCard>

    <DemoCard name="Accordion" note="trigger 放在标题里，读屏可以按标题跳转" stack>
      <Accordion class="w-80">
        <AccordionItem value="shipping">
          <AccordionHeader>
            <AccordionTrigger>配送要多久？</AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel class="text-xs" style="color: var(--ui-muted-foreground)">
            一般 5 到 7 个工作日送达，偏远地区会多一天。
          </AccordionPanel>
        </AccordionItem>
        <AccordionItem value="returns">
          <AccordionHeader>
            <AccordionTrigger>可以退货吗？</AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel class="text-xs" style="color: var(--ui-muted-foreground)">
            签收 30 天内可以退，吊牌别拆。
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
    </DemoCard>

    <DemoCard name="Collapsible" note="比 Accordion 更轻，面板内容不会被销毁">
      <Collapsible class="w-64">
        <CollapsibleTrigger>订单详情</CollapsibleTrigger>
        <CollapsiblePanel class="text-xs" style="color: var(--ui-muted-foreground)">
          亚麻衬衫 × 2，共 ¥596。
        </CollapsiblePanel>
      </Collapsible>
    </DemoCard>

    <DemoCard name="Navigation Menu" note="按钮展开一组普通链接，属于披露式导航" stack>
      <NavigationMenu aria-label="站内导航">
        <NavigationMenuList>
          <NavigationMenuItem value="guides">
            <NavigationMenuTrigger>指南</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div class="flex w-56 flex-col gap-1.5 p-3">
                <NavigationMenuLink href="#preview">快速开始</NavigationMenuLink>
                <NavigationMenuLink href="#preview">安装</NavigationMenuLink>
                <NavigationMenuLink href="#preview">组件索引</NavigationMenuLink>
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem value="reference">
            <NavigationMenuTrigger>参考</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div class="flex w-56 flex-col gap-1.5 p-3">
                <NavigationMenuLink href="#preview">API</NavigationMenuLink>
                <NavigationMenuLink href="#preview">无障碍</NavigationMenuLink>
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    </DemoCard>

    <DemoCard name="Tree" note="分支可以展开，方向键在节点之间移动" stack>
      <div class="w-64">
        <Tree aria-label="项目文件" :default-expanded="['src']">
          <TreeItem value="src">
            <TreeItemLabel>
              <TreeItemIndicator />
              src
            </TreeItemLabel>
            <TreeGroup>
              <TreeItem value="src/index.ts">
                <TreeItemLabel>index.ts</TreeItemLabel>
              </TreeItem>
              <TreeItem value="src/router.ts">
                <TreeItemLabel>router.ts</TreeItemLabel>
              </TreeItem>
            </TreeGroup>
          </TreeItem>
          <TreeItem value="package.json">
            <TreeItemLabel>package.json</TreeItemLabel>
          </TreeItem>
        </Tree>
      </div>
    </DemoCard>

    <DemoCard name="Separator" note="横向、纵向都行，纯装饰时对读屏隐藏">
      <div class="w-64">
        <p class="text-xs font-medium" style="color: var(--ui-foreground)">Hollis Grant</p>
        <Separator class="my-2" />
        <p class="text-xs" style="color: var(--ui-muted-foreground)">负责结算与入驻流程的设计。</p>
      </div>
      <div class="flex h-16 items-center gap-3 text-xs">
        <span>左</span>
        <Separator orientation="vertical" />
        <span>右</span>
      </div>
    </DemoCard>

    <DemoCard name="Resizable" note="拖动手柄或聚焦后用方向键调整，双击可折叠" stack>
      <div class="w-full max-w-lg">
        <Resizable>
          <ResizablePanel :default-size="30">文件</ResizablePanel>
          <ResizableHandle aria-label="调整文件栏宽度" />
          <ResizablePanel>编辑器</ResizablePanel>
        </Resizable>
      </div>
    </DemoCard>

    <DemoCard name="Scroll Area" note="滚动条样式由一个 thumb 决定，边缘还有渐隐提示" stack>
      <ScrollArea style="height: 9rem; width: 18rem">
        <ScrollAreaViewport role="region" aria-label="发布说明">
          <ScrollAreaContent>
            <p v-for="index in 8" :key="index" class="text-xs" style="color: var(--ui-muted-foreground)">
              第 {{ index }} 条：修掉了弹层在窄屏下的偏移，顺便把焦点环做得更明显。
            </p>
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="vertical">
          <ScrollAreaThumb />
        </ScrollAreaScrollbar>
      </ScrollArea>
    </DemoCard>

    <DemoCard name="Carousel" note="原生滚动 + 键盘控制，指示器和自动播放都是可选的" stack>
      <Carousel aria-label="推荐" class="max-w-md">
        <CarouselViewport>
          <CarouselContent>
            <CarouselItem v-for="index in 3" :key="index">
              <div
                class="flex h-24 items-center justify-center text-xs"
                style="background: var(--ui-muted); color: var(--ui-muted-foreground); border-radius: var(--ui-radius)"
              >
                第 {{ index }} 张
              </div>
            </CarouselItem>
          </CarouselContent>
        </CarouselViewport>
        <CarouselPrevious aria-label="上一张" />
        <CarouselNext aria-label="下一张" />
      </Carousel>
    </DemoCard>
  </section>
</template>
